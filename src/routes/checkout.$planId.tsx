import { createFileRoute } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import Whop from "@whop/sdk";
import { useEffect, useRef, useState } from "react";
import { COMPANY, PLANS } from "../data/business";

// Fill in per store. Everything else in this file is the standard design.
const STORE = {
	brandColor: COMPANY.brandColor,
	pageBackground: COMPANY.pageBackground,
	wordmark: { src: "/summit-wordmark.svg", alt: COMPANY.name },
	// This is a service business, not a shipped-goods store — the address
	// element below is relabeled "Property address" and doubles as the job
	// site / billing address rather than a delivery destination. Empty means
	// no restriction — every country shows in the picker. Set specific ISO
	// 3166-1 alpha-2 codes here (e.g. ["US"]) only if this business truly
	// can't take jobs outside a fixed set of countries.
	shipCountries: [] as string[],
	// Whop works sales tax out when the payment goes through, so the totals on
	// this page are before tax and the card is charged more. Only set this true
	// when every plan is priced with `override_tax_type: "inclusive"` — then
	// the total shown really is the whole amount.
	taxIncluded: false,
	policyLinks: [
		{ label: "Refund policy", href: "/#refund-policy" },
		{ label: "Privacy policy", href: "/#privacy-policy" },
		{ label: "Terms of service", href: "/#terms" },
		{ label: "Contact", href: "/#estimate" },
	],
	// Plans that should save the buyer's card for later, off-session — used to
	// bill the final balance afterward through the Whop Invoices API without
	// asking the customer to re-enter their card. Only the project deposit
	// needs this; the inspection fee and flat-rate repair are one-and-done.
	saveCardPlanIds: [PLANS.deposit.planId] as string[],
};

const viteEnv: Record<string, string | undefined> = import.meta.env ?? {};

const ELEMENTS_SRC =
	viteEnv.VITE_WHOP_ELEMENTS_SRC ??
	"https://js.whop.cloud/elements/amber/elements.js";
const EXPRESS_LOADER_SRC = "https://js.whop.com/static/checkout/loader.js";
const ENVIRONMENT = viteEnv.VITE_WHOP_ENVIRONMENT ?? "production";
const API_BASE = (
	viteEnv.VITE_WHOP_API_BASE ?? "https://api.whop.com/api/v1"
).replace(/\/$/, "");
// The page's own address, unless overridden. Whop rejects a return URL that is
// not HTTPS, except for exact `localhost`.
const RETURN_ORIGIN = viteEnv.VITE_WHOP_RETURN_ORIGIN?.replace(/\/$/, "");

type FreeItem = {
	title: string;
	subtitle: string;
	image: string;
	quantity: number;
};

type OrderLine = {
	title: string;
	subtitle: string;
	image: string;
	quantity: number;
	price: number;
	originalPrice?: number;
	discount?: { name: string; amount: number };
	freeItems?: FreeItem[];
};

type Order = {
	currency: string;
	lines: OrderLine[];
	note?: string;
};

type OrderItem = { planId: string; quantity: number };

/**
 * The optional `items` search param carries the whole cart for the order
 * summary, as `planId:quantity` pairs joined with commas. The plan in the URL
 * path is the one that is charged — for a multi-line cart that is the hidden
 * one-off plan the store's server minted for exactly this cart. These lines
 * are display only, priced from their own plans on the server, so a tampered
 * param can change what the summary shows but never what is paid.
 */
function parseItems(raw: unknown): OrderItem[] {
	if (typeof raw !== "string" || !raw) return [];
	return raw.split(",").flatMap((entry) => {
		const [planId, count] = entry.split(":");
		const quantity = Math.floor(Number(count ?? 1));
		if (!planId || !Number.isFinite(quantity) || quantity < 1) return [];
		return [{ planId, quantity }];
	});
}

// Prices on the wire are in whole currency; this page counts in cents.
function cents(amount: number | null | undefined): number {
	return Math.round((amount ?? 0) * 100);
}

async function planLine(
	whop: InstanceType<typeof Whop>,
	item: OrderItem,
): Promise<(OrderLine & { currency: string }) | null> {
	const plan = await whop.plans.retrieve(item.planId).catch(() => null);
	if (!plan) return null;

	const product = plan.product as { id?: string; title?: string } | null;
	const gallery = product?.id
		? await whop.products
				.retrieve(product.id)
				.then((record) => record.gallery_images)
				.catch(() => undefined)
		: undefined;

	const struck = (plan as { strike_through_initial_price?: number })
		.strike_through_initial_price;
	return {
		currency: (plan.currency ?? "usd").toUpperCase(),
		title: product?.title ?? plan.title ?? "",
		subtitle: product?.title ? (plan.title ?? "") : "",
		image: gallery?.[0]?.url ?? "",
		quantity: item.quantity,
		price: cents(plan.initial_price) * item.quantity,
		originalPrice: struck == null ? undefined : cents(struck) * item.quantity,
	};
}

// Asks Whop what is being bought, so a plan created after the import is
// purchasable and a price edited in Whop is the price charged. Server-side
// because only server code is given the API credential.
//
// Fill in when the cart carries discounts, bundled free items, or a
// recurring-charge note. The order summary already renders all of them.
const loadOrder = createServerFn({ method: "GET" })
	.inputValidator(
		(input: { planId: string; quantity: number; items: OrderItem[] }) => input,
	)
	.handler(async ({ data }): Promise<Order | null> => {
		const whop = new Whop({
			apiKey: process.env.WHOP_API_KEY ?? "",
			baseURL: `${process.env.WHOP_API_ORIGIN ?? "https://api.whop.com"}/api/v1`,
		});

		const wanted =
			data.items.length > 0
				? data.items
				: [{ planId: data.planId, quantity: data.quantity }];
		const lines = (
			await Promise.all(wanted.map((item) => planLine(whop, item)))
		).filter((line) => line !== null);
		if (lines.length === 0) return null;

		return {
			currency: lines[0].currency,
			lines: lines.map(({ currency: _currency, ...line }) => line),
		};
	});

// Shape Whop's address element hands back on every change. It already follows
// confirmation-token `billing_details` names, so it can be forwarded almost
// as-is to both the checkout session's shipping address and the payment's
// billing address.
type ElementAddress = {
	name?: string;
	line1?: string;
	line2?: string;
	city?: string;
	state?: string;
	postal_code?: string;
	country: string;
};

type AddressValue = {
	complete: boolean;
	address: ElementAddress;
	custom: Record<string, string>;
};

type EmailValue = {
	email: string;
	complete: boolean;
};

// The session API only keeps the address keys it knows and takes the phone as
// a top-level `phone_number`, so a phone nested in the address would be
// silently dropped.
function shippingSavePayload(value: AddressValue) {
	const { address, custom } = value;
	const phone = custom.phone?.trim();
	return {
		shipping_address: {
			name: address.name?.trim(),
			line1: address.line1?.trim(),
			line2: address.line2?.trim() || undefined,
			city: address.city?.trim(),
			state: address.state?.trim(),
			postal_code: address.postal_code?.trim(),
			country: address.country,
		},
		...(phone ? { phone_number: phone } : {}),
	};
}

function billingPayload(value: AddressValue) {
	const { address } = value;
	return {
		line1: address.line1?.trim(),
		line2: address.line2?.trim() || undefined,
		city: address.city?.trim(),
		state: address.state?.trim(),
		postal_code: address.postal_code?.trim(),
		country: address.country,
	};
}

function money(amount: number, currency: string): string {
	return new Intl.NumberFormat("en-US", {
		style: "currency",
		currency,
	}).format(amount / 100);
}

function returnUrl(): string {
	if (typeof window === "undefined") return "";
	return `${RETURN_ORIGIN ?? window.location.origin}/order-complete`;
}

async function readJson(response: Response) {
	const body = await response.json();
	if (!response.ok) {
		throw new Error(body?.error?.message ?? "Checkout could not continue.");
	}
	return body;
}

function loadScript(src: string, flag?: string) {
	return new Promise<void>((resolve, reject) => {
		const existing = document.querySelector(`script[src="${src}"]`);
		if (existing) {
			if (existing.getAttribute("data-loaded") === "true") {
				resolve();
				return;
			}
			existing.addEventListener("load", () => resolve());
			existing.addEventListener("error", () => reject(new Error(src)));
			return;
		}
		const script = document.createElement("script");
		script.src = src;
		script.async = true;
		if (flag) script.setAttribute(flag, "");
		script.addEventListener("load", () => {
			script.setAttribute("data-loaded", "true");
			resolve();
		});
		script.addEventListener("error", () => reject(new Error(src)));
		document.head.append(script);
	});
}

const STYLES = `
.ck { --brand: ${STORE.brandColor}; --page-bg: ${STORE.pageBackground}; color: #111111; }
.ck-header { position: relative; display: flex; align-items: center; justify-content: center; height: 86px; background: #ffffff; border-bottom: 1px solid #dedede; }
.ck-wordmark { display: block; width: 140px; height: 45px; object-fit: contain; }
.ck-bands { display: flex; min-height: calc(100vh - 86px); background: linear-gradient(to right, var(--page-bg) 0 53.5%, #f5f5f5 53.5% 100%); font-family: system-ui, -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif; }
.ck-band-left { display: flex; justify-content: flex-end; width: 53.5%; padding: 40px 40px 80px 0; box-sizing: border-box; }
.ck-band-right { width: 46.5%; padding: 40px 0 80px 40px; box-sizing: border-box; }
.ck-column { width: 500px; }
.ck-summary { position: sticky; top: 40px; width: 400px; }
.ck-section { margin-bottom: 32px; }
.ck-heading { margin: 0 0 14px; font-size: 20px; font-weight: 600; color: #000000; }
.ck-express { display: none; }
.ck-express-on { display: block; }
.ck-or { display: flex; align-items: center; gap: 12px; margin: 14px 0 0; font-size: 13px; color: #6b7177; }
.ck-or::before, .ck-or::after { content: ""; flex: 1; height: 1px; background: #dedede; }
.ck-email-slot { min-height: 49px; }
.ck-address-slot { min-height: 60px; }
.ck-secure { margin: 0; font-size: 14px; color: #707070; }
.ck-panel { padding: 16px; background: #f5f5f5; border-radius: 12px; }
.ck-panel-state { margin: 0; font-size: 14px; color: #545454; }
.ck-panel-error { margin: 0; font-size: 14px; color: #b3261e; }
.ck-card-label { margin-bottom: 4px; font-size: 12px; color: #707070; }
.ck-card-slot { height: 47px; }
.ck-card-row { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-top: 10px; }
.ck-billing-toggle { display: flex; align-items: center; gap: 8px; margin-top: 14px; font-size: 14px; color: #111111; }
.ck-billing-toggle input { width: 16px; height: 16px; accent-color: var(--brand); }
.ck-billing-fields { margin-top: 14px; }
.ck-charged { margin: 10px 0 0; font-size: 12px; color: #707070; }
.ck-error { margin: 14px 0 0; font-size: 14px; color: #b3261e; }
.ck-submit { width: 100%; height: 50px; margin-top: 14px; border: 0; border-radius: 12px; background: var(--brand); color: #ffffff; font-family: inherit; font-size: 16px; font-weight: 600; cursor: pointer; }
.ck-submit:disabled { opacity: 0.5; cursor: not-allowed; }
.ck-branding { margin-top: 14px; min-height: 20px; }
.ck-policies { display: flex; flex-wrap: wrap; gap: 16px; margin-top: 48px; padding-top: 24px; border-top: 1px solid #dedede; }
.ck-policies a { font-size: 14px; color: var(--brand); text-decoration: underline; }
.ck-line { display: flex; align-items: flex-start; gap: 12px; }
.ck-line + .ck-line { margin-top: 16px; }
.ck-thumb-wrap { position: relative; flex: 0 0 auto; }
.ck-thumb { display: block; width: 64px; height: 64px; box-sizing: border-box; object-fit: cover; border: 2px solid #ffffff; border-radius: 16px; }
.ck-thumb-empty { background: #e5e5e5; }
.ck-badge { position: absolute; top: 0; right: 0; display: flex; align-items: center; justify-content: center; width: 20px; height: 20px; transform: translate(50%, -50%); border-radius: 50%; background: #000000; color: #ffffff; font-size: 12px; font-weight: 600; }
.ck-line-body { flex: 1; min-width: 0; }
.ck-line-title { margin: 0; font-size: 14px; color: #000000; }
.ck-line-subtitle { margin: 2px 0 0; font-size: 12px; color: #666666; }
.ck-line-discount { display: flex; align-items: center; gap: 4px; margin: 2px 0 0; font-size: 12px; color: #666666; }
.ck-line-prices { text-align: right; }
.ck-line-original { margin: 0; font-size: 12px; color: #666666; text-decoration: line-through; }
.ck-line-price { margin: 0; font-size: 14px; color: #000000; }
.ck-free { position: relative; display: flex; align-items: flex-start; gap: 12px; margin: 12px 0 0 32px; }
.ck-free::before { content: ""; position: absolute; left: -16px; top: -12px; bottom: 50%; width: 1px; background: #dedede; }
.ck-free::after { content: ""; position: absolute; left: -16px; bottom: 50%; width: 16px; height: 1px; background: #dedede; }
.ck-free-thumb { width: 40px; height: 40px; border-radius: 12px; }
.ck-free-badge { width: 18px; height: 18px; }
.ck-totals { margin-top: 24px; }
.ck-total-row { display: flex; justify-content: space-between; font-size: 14px; color: #111111; }
.ck-total-row + .ck-total-row { margin-top: 8px; }
.ck-grand { display: flex; justify-content: space-between; margin-top: 16px; font-size: 18px; font-weight: 600; color: #111111; }
.ck-currency { margin-right: 6px; font-size: 12px; font-weight: 400; color: #666666; }
.ck-savings { display: flex; align-items: center; justify-content: space-between; margin-top: 8px; font-size: 14px; font-weight: 600; color: #111111; }
.ck-savings-label { display: flex; align-items: center; gap: 6px; }
.ck-tax { margin: 8px 0 0; font-size: 12px; color: #666666; }
.ck-note { margin-top: 16px; padding-top: 16px; border-top: 1px solid #dedede; font-size: 14px; font-weight: 600; color: #111111; }
.ck-bar { display: none; }
@media (max-width: 900px) {
	.ck-bar { display: flex; align-items: center; justify-content: space-between; width: 100%; height: 64px; padding: 0 14px; box-sizing: border-box; background: #f5f5f5; border: 0; border-bottom: 1px solid #dedede; font-family: inherit; cursor: pointer; }
	.ck-bar-label { display: flex; align-items: center; gap: 6px; font-size: 14px; color: #111111; }
	.ck-bar-chevron { color: var(--brand); }
	.ck-bar-totals { text-align: right; }
	.ck-bar-original { margin: 0; font-size: 12px; color: #666666; text-decoration: line-through; }
	.ck-bar-total { margin: 0; font-size: 14px; font-weight: 600; color: #111111; }
	.ck-bands { display: block; min-height: 0; background: var(--page-bg); }
	.ck-band-left { display: block; width: 100%; padding: 24px 14px 40px; }
	.ck-band-right { display: none; width: 100%; padding: 24px 14px 40px; background: #f5f5f5; }
	.ck-open .ck-band-right { display: block; }
	.ck-column, .ck-summary { position: static; width: 100%; }
}
`;

function TagIcon() {
	return (
		<svg width="12" height="12" viewBox="0 0 16 16" aria-hidden="true">
			<path
				d="M1.5 7.2V2.5a1 1 0 0 1 1-1h4.7a1 1 0 0 1 .7.3l6.3 6.3a1 1 0 0 1 0 1.4l-4.7 4.7a1 1 0 0 1-1.4 0L1.8 7.9a1 1 0 0 1-.3-.7Z"
				fill="none"
				stroke="currentColor"
				strokeWidth="1.2"
			/>
			<circle cx="4.8" cy="4.8" r="1" fill="currentColor" />
		</svg>
	);
}

// Some products have no gallery image at all, and an empty string in an
// <img src> renders as a broken image — show a plain grey block of the same
// shape instead.
function Thumb(props: {
	image: string;
	title: string;
	quantity: number;
	small?: boolean;
}) {
	const size = props.small ? " ck-free-thumb" : "";
	return (
		<div className="ck-thumb-wrap">
			{props.image ? (
				<img
					className={`ck-thumb${size}`}
					src={props.image}
					alt={props.title}
				/>
			) : (
				<div className={`ck-thumb ck-thumb-empty${size}`} aria-hidden="true" />
			)}
			<span className={`ck-badge${props.small ? " ck-free-badge" : ""}`}>
				{props.quantity}
			</span>
		</div>
	);
}

function OrderSummary(props: { order: Order; total: number; totalCurrency: string }) {
	const { order, total, totalCurrency } = props;
	const itemCount = order.lines.reduce((sum, line) => sum + line.quantity, 0);
	const subtotal = order.lines.reduce((sum, line) => sum + line.price, 0);
	const savings =
		order.lines.reduce(
			(sum, line) => sum + (line.originalPrice ?? line.price),
			0,
		) - subtotal;

	return (
		<div className="ck-summary">
			{order.lines.map((line, index) => (
				<div key={`${line.title}-${index}`}>
					<div className="ck-line">
						<Thumb
							image={line.image}
							title={line.title}
							quantity={line.quantity}
						/>
						<div className="ck-line-body">
							<p className="ck-line-title">{line.title}</p>
							<p className="ck-line-subtitle">{line.subtitle}</p>
							{line.discount ? (
								<p className="ck-line-discount">
									<TagIcon />
									{line.discount.name} −
									{money(line.discount.amount, order.currency)}
								</p>
							) : null}
						</div>
						<div className="ck-line-prices">
							{line.originalPrice && line.originalPrice !== line.price ? (
								<p className="ck-line-original">
									{money(line.originalPrice, order.currency)}
								</p>
							) : null}
							<p className="ck-line-price">
								{money(line.price, order.currency)}
							</p>
						</div>
					</div>
					{(line.freeItems ?? []).map((free, freeIndex) => (
						<div className="ck-free" key={`${free.title}-${freeIndex}`}>
							<Thumb
								image={free.image}
								title={free.title}
								quantity={free.quantity}
								small
							/>
							<div className="ck-line-body">
								<p className="ck-line-title">{free.title}</p>
								<p className="ck-line-subtitle">{free.subtitle}</p>
							</div>
							<div className="ck-line-prices">
								<p className="ck-line-price">FREE</p>
							</div>
						</div>
					))}
				</div>
			))}

			<div className="ck-totals">
				<div className="ck-total-row">
					<span>
						Subtotal · {itemCount} item{itemCount === 1 ? "" : "s"}
					</span>
					<span>{money(subtotal, order.currency)}</span>
				</div>
				<div className="ck-total-row">
					<span>Service fee</span>
					<span>Included</span>
				</div>
				<div className="ck-grand">
					<span>Total</span>
					<span>
						<span className="ck-currency">{totalCurrency}</span>
						{money(total, totalCurrency)}
					</span>
				</div>
				{savings > 0 ? (
					<div className="ck-savings">
						<span className="ck-savings-label">
							<TagIcon />
							TOTAL SAVINGS
						</span>
						<span>{money(savings, order.currency)}</span>
					</div>
				) : null}
				<p className="ck-tax">
					{STORE.taxIncluded
						? "Tax is included. The total shown is the whole amount."
						: "Sales tax is added at payment, so your card is charged more than the total shown."}
				</p>
				{order.note ? <div className="ck-note">{order.note}</div> : null}
			</div>
		</div>
	);
}

export const Route = createFileRoute("/checkout/$planId")({
	component: CheckoutPage,
	validateSearch: (search: Record<string, unknown>) => ({
		quantity: Math.max(1, Number(search.quantity ?? 1) || 1),
		items: typeof search.items === "string" ? search.items : "",
	}),
	loaderDeps: ({ search }) => ({
		quantity: search.quantity,
		items: search.items,
	}),
	loader: ({ params, deps }) =>
		loadOrder({
			data: {
				planId: params.planId,
				quantity: deps.quantity,
				items: parseItems(deps.items),
			},
		}),
	head: () => ({ meta: [{ title: "Checkout" }] }),
});

function CheckoutPage() {
	const { planId } = Route.useParams();
	const { quantity } = Route.useSearch();
	const order = Route.useLoaderData();

	const cardNumberRef = useRef<HTMLDivElement>(null);
	const cardExpiryRef = useRef<HTMLDivElement>(null);
	const cardCvcRef = useRef<HTMLDivElement>(null);
	const brandingRef = useRef<HTMLDivElement>(null);
	const emailRef = useRef<HTMLDivElement>(null);
	const shippingAddressRef = useRef<HTMLDivElement>(null);
	const billingAddressRef = useRef<HTMLDivElement>(null);
	const expressRef = useRef<HTMLDivElement>(null);
	const whopRef = useRef<any>(null);
	const paymentsRef = useRef<any>(null);
	const cardFieldsRef = useRef<any>(null);
	const brandingElementRef = useRef<any>(null);
	const emailElementRef = useRef<any>(null);
	const shippingAddressElementRef = useRef<any>(null);
	const billingAddressElementRef = useRef<any>(null);
	const sessionRef = useRef<any>(null);

	const [mounted, setMounted] = useState(false);
	const [panelError, setPanelError] = useState<string | null>(null);
	const [error, setError] = useState<string | null>(null);
	const [submitting, setSubmitting] = useState(false);
	const [emailValue, setEmailValue] = useState<EmailValue>({
		email: "",
		complete: false,
	});
	const [shippingValue, setShippingValue] = useState<AddressValue | null>(null);
	const [billingValue, setBillingValue] = useState<AddressValue | null>(null);
	const [billingSameAsShipping, setBillingSameAsShipping] = useState(true);
	const [sessionId, setSessionId] = useState<string | null>(null);
	const [savedShippingKey, setSavedShippingKey] = useState<string | null>(null);
	const [saveAttempt, setSaveAttempt] = useState(0);
	const [cardComplete, setCardComplete] = useState(false);
	const [expressVisible, setExpressVisible] = useState(false);
	const [summaryOpen, setSummaryOpen] = useState(false);
	const [quotedTotal, setQuotedTotal] = useState<number | null>(null);
	// The checkout session's own quote is the only source of truth for what the
	// buyer is actually charged. Adaptive pricing (or any future multi-currency
	// feature) can quote a session in a currency different from the plan's
	// listed currency — labeling that amount with the wrong currency code is
	// what makes a correctly-converted charge look like a runaway overcharge.
	const [quotedCurrency, setQuotedCurrency] = useState<string | null>(null);

	const emailComplete = emailValue.complete;
	const deliveryComplete = shippingValue?.complete ?? false;
	const billingComplete =
		billingSameAsShipping || (billingValue?.complete ?? false);
	const listedCurrency = order?.currency ?? "USD";
	const currency = quotedCurrency ?? listedCurrency;
	const listedTotal =
		order?.lines.reduce((sum, line) => sum + line.price, 0) ?? 0;
	const chargedTotal = quotedTotal ?? listedTotal;

	// An address counts as saved only against the session it was sent to, and
	// only in the exact form that was sent — any edit changes this key and the
	// save below runs again on its own.
	const shippingKey =
		sessionId && shippingValue?.complete
			? `${sessionId}|${JSON.stringify(shippingSavePayload(shippingValue))}`
			: null;
	const shippingSaved =
		shippingKey !== null && savedShippingKey === shippingKey;

	useEffect(() => {
		if (!order) return;
		let destroyed = false;

		(async () => {
			try {
				await loadScript(ELEMENTS_SRC, "data-whop-elements");
				if (destroyed) return;

				const response = await fetch(`${API_BASE}/checkout_sessions`, {
					method: "POST",
					headers: { "Content-Type": "application/json" },
					body: JSON.stringify({
						items: [{ plan: planId, quantity }],
						return_url: returnUrl(),
					}),
				});
				const session = await readJson(response);
				if (destroyed) return;
				sessionRef.current = session;
				setSessionId(session.id);

				const amount = Math.round(
					Number(session.quote.breakdown.total.amount) * 100,
				);
				setQuotedTotal(amount);
				setQuotedCurrency(
					typeof session.quote.currency === "string"
						? session.quote.currency.toUpperCase()
						: null,
				);

				const whop = (window as any).WhopElements({ environment: ENVIRONMENT });
				whopRef.current = whop;
				const payments = whop.payments.create({
					// `seller` once the API serves it, `account` from generated copies' older servers —
					// this template is COPIED into storefronts, so it must survive both sides of the rename.
					accountId: (session.seller ?? session.account).id,
					currency: session.quote.currency,
					amount,
					paymentMethodConfiguration: session.payment_method_configuration,
					checkoutSession: {
						id: session.id,
						clientSecret: session.client_secret,
					},
					returnUrl: returnUrl(),
					// The project deposit saves the card so the final balance can be
					// billed later through the Invoices API without the customer
					// re-entering payment details.
					...(STORE.saveCardPlanIds.includes(planId)
						? { setupFutureUsage: "off_session" as const }
						: {}),
					appearance: {
						// The page is light, so the branding wordmark and every other
						// element must render dark-on-light too — left unset it can
						// default to dark mode and paint text too light to see here.
						theme: { appearance: "light" },
						classes: {
							"whop-Card": { fontSize: "14px", color: "#111111" },
							"whop-CardField": { backgroundColor: "transparent" },
							"whop-CardFieldGroup": {
								backgroundColor: "transparent",
								border: "none",
							},
							"whop-CardFieldInput": {
								height: "47px",
								minHeight: "47px",
								border: "none",
								backgroundColor: "transparent",
								fontSize: "14px",
								color: "#111111",
							},
						},
					},
				});
				paymentsRef.current = payments;

				// The branding notice is REQUIRED: every other payments element holds
				// its reveal until it is mounted, and confirmation refuses without it
				// on the page. It sits under the Complete Purchase button.
				const branding = payments.create("branding");
				brandingElementRef.current = branding;
				branding.mount(brandingRef.current);

				// Seeded from whatever was already typed, so a remount doesn't send
				// the shopper back to a blank email and address.
				const emailElement = payments.create("email", {
					defaultValue: emailValue.email || undefined,
					onChange: (payload: any) => setEmailValue(payload),
					onError: (event: any) => setPanelError(event.message),
				});
				emailElementRef.current = emailElement;
				emailElement.mount(emailRef.current);

				const shippingAddress = payments.create("address", {
					mode: "shipping",
					name: "combined",
					allowedCountries:
						STORE.shipCountries.length > 0 ? STORE.shipCountries : undefined,
					defaultValues: shippingValue
						? { address: shippingValue.address }
						: undefined,
					customFields: [
						{
							key: "phone",
							label: "Phone (optional)",
							type: "phone",
							position: "after_address",
							required: false,
						},
					],
					onChange: (payload: any) => setShippingValue(payload),
					onError: (event: any) => setPanelError(event.message),
				});
				shippingAddressElementRef.current = shippingAddress;
				shippingAddress.mount(shippingAddressRef.current);

				const cardFields = payments.create("cardFields", {
					layout: "stacked",
					onChange: (payload: any) => setCardComplete(payload.complete),
				});
				cardFieldsRef.current = cardFields;
				setMounted(true);
				cardFields
					.create("cardNumber", {
						onError: (event: any) => setPanelError(event.message),
					})
					.mount(cardNumberRef.current);
				cardFields
					.create("cardExpiry", {
						onError: (event: any) => setPanelError(event.message),
					})
					.mount(cardExpiryRef.current);
				cardFields
					.create("cardCvc", {
						onError: (event: any) => setPanelError(event.message),
					})
					.mount(cardCvcRef.current);
			} catch (failure) {
				if (destroyed) return;
				setPanelError(
					failure instanceof Error
						? failure.message
						: "This checkout could not be opened.",
				);
			}
		})();

		return () => {
			destroyed = true;
			cardFieldsRef.current?.destroy?.();
			brandingElementRef.current?.destroy?.();
			emailElementRef.current?.destroy?.();
			shippingAddressElementRef.current?.destroy?.();
			paymentsRef.current?.destroy?.();
			cardFieldsRef.current = null;
			brandingElementRef.current = null;
			emailElementRef.current = null;
			shippingAddressElementRef.current = null;
			paymentsRef.current = null;
			sessionRef.current = null;
			// A remount must not leave the old iframes sitting under the new ones.
			// Email and address are re-seeded from state above, so nothing typed is
			// lost — only the card, which belonged to the session that went away.
			for (const slot of [
				cardNumberRef,
				cardExpiryRef,
				cardCvcRef,
				emailRef,
				shippingAddressRef,
				brandingRef,
			]) {
				if (slot.current) slot.current.innerHTML = "";
			}
			setSessionId(null);
			setCardComplete(false);
			setMounted(false);
			// The next plan must not show this one's price while its own session
			// loads, and a failure here must not leave the next plan's button
			// disabled.
			setQuotedTotal(null);
			setQuotedCurrency(null);
			setPanelError(null);
		};
	}, [order, planId, quantity]);

	useEffect(() => {
		if (!mounted) return;
		// The express button takes a plan, not a line item, so it always pays for
		// one unit of it. Showing it on a multi-unit order would charge the wrong
		// total. A combined plan (quantity 1, priced for the whole cart) is fine.
		if (quantity > 1) return;
		const host = expressRef.current;
		if (!host) return;
		let button: HTMLElement | null = null;
		let destroyed = false;

		const onResolved = (event: Event) => {
			const detail = (event as CustomEvent<{ rendered?: string }>).detail;
			setExpressVisible(detail?.rendered !== "none");
		};

		loadScript(EXPRESS_LOADER_SRC)
			.then(() => {
				if (destroyed) return;
				button = document.createElement("whop-express-checkout-button");
				button.setAttribute("plan-id", planId);
				button.setAttribute("return-url", returnUrl());
				button.setAttribute("methods", "apple-pay,google-pay");
				button.setAttribute("theme", "light");
				button.addEventListener("express-method-resolved", onResolved);
				host.append(button);
			})
			.catch(() => {
				if (destroyed) return;
				setExpressVisible(false);
			});

		return () => {
			destroyed = true;
			button?.removeEventListener("express-method-resolved", onResolved);
			button?.remove();
			setExpressVisible(false);
		};
	}, [mounted, planId, quantity]);

	// A separate address form only exists while the billing box is unticked.
	// Mounted on the same payments handle as everything else, so it shares its
	// branding requirement and confirmation flow.
	useEffect(() => {
		if (!mounted || billingSameAsShipping) return;
		const payments = paymentsRef.current;
		const host = billingAddressRef.current;
		if (!payments || !host) return;

		const billingAddress = payments.create("address", {
			mode: "billing",
			name: "combined",
			defaultValues: billingValue
				? { address: billingValue.address }
				: undefined,
			onChange: (payload: any) => setBillingValue(payload),
			onError: (event: any) => setPanelError(event.message),
		});
		billingAddressElementRef.current = billingAddress;
		billingAddress.mount(host);

		return () => {
			billingAddress.destroy?.();
			billingAddressElementRef.current = null;
			if (host) host.innerHTML = "";
		};
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [mounted, billingSameAsShipping]);

	async function saveShippingAddress(
		value: AddressValue,
		key: string,
	): Promise<boolean> {
		const session = sessionRef.current;
		if (!session) return false;
		try {
			const response = await fetch(
				`${API_BASE}/checkout_sessions/${session.id}`,
				{
					method: "PATCH",
					headers: { "Content-Type": "application/json" },
					body: JSON.stringify({
						client_secret: session.client_secret,
						...shippingSavePayload(value),
					}),
				},
			);
			const updated = await readJson(response);
			// The session can be replaced while this save is in the air. The reply
			// then belongs to a session that is no longer on screen, so drop it
			// rather than overwrite the live one.
			if (sessionRef.current?.id !== session.id) return false;
			// Whop leaves the client secret out of this reply, and every later call
			// needs it, so keep the one we already have. Without this the next call
			// is sent with no secret and Whop answers "Checkout session not found".
			sessionRef.current = {
				...updated,
				client_secret: updated.client_secret ?? session.client_secret,
			};
			// The address can change the quote (shipping, for one), so show the
			// re-quoted total rather than the one from before the address existed.
			const total = Number(updated?.quote?.breakdown?.total?.amount);
			if (Number.isFinite(total)) setQuotedTotal(Math.round(total * 100));
			if (typeof updated?.quote?.currency === "string") {
				setQuotedCurrency(updated.quote.currency.toUpperCase());
			}
			setSavedShippingKey(key);
			setError(null);
			return true;
		} catch {
			setError(
				"We could not save your delivery address. Check it over and it will save again.",
			);
			return false;
		}
	}

	// The backoff belongs to one address on one session. An edit, a landed
	// save, or a new session changes the key, and the next save must go back to
	// the quick debounce rather than inherit a 30-second wait from old
	// failures.
	useEffect(() => {
		setSaveAttempt(0);
	}, [shippingKey]);

	// Saving on every keystroke is a request per character, so let the typing
	// settle first. Autofill counts as a change too, so an address filled in one
	// go still saves without another keystroke. A save that fails backs off and
	// tries again on its own: Complete Purchase stays disabled until it lands,
	// and no keystroke may be coming to retry on.
	useEffect(() => {
		if (!shippingKey || shippingSaved || !shippingValue) return;
		let cancelled = false;
		const timer = setTimeout(
			() => {
				void saveShippingAddress(shippingValue, shippingKey).then((saved) => {
					if (saved || cancelled) return;
					setSaveAttempt((attempt) => attempt + 1);
				});
			},
			saveAttempt === 0 ? 600 : Math.min(2000 * 2 ** saveAttempt, 30000),
		);
		return () => {
			cancelled = true;
			clearTimeout(timer);
		};
	}, [shippingKey, shippingSaved, shippingValue, saveAttempt]);

	async function onCompletePurchase() {
		const session = sessionRef.current;
		if (!session) return;
		setSubmitting(true);
		setError(null);
		try {
			const addressValue = billingSameAsShipping ? shippingValue : billingValue;
			if (!addressValue) {
				throw new Error("Enter a billing address to continue.");
			}
			const { confirmationToken } =
				await paymentsRef.current.createConfirmationToken({
					billingDetails: {
						email: emailValue.email.trim(),
						name: addressValue.address.name?.trim(),
						address: billingPayload(addressValue),
					},
				});

			const response = await fetch(
				`${API_BASE}/checkout_sessions/${session.id}/confirm`,
				{
					method: "POST",
					headers: { "Content-Type": "application/json" },
					body: JSON.stringify({
						client_secret: session.client_secret,
						confirmation_token: confirmationToken,
						attestations: { tos_accepted: true },
						expected_quoted_at: session.quote.quoted_at,
					}),
				},
			);
			const result = await readJson(response);

			if (result.last_confirm_error) {
				throw new Error(
					result.last_confirm_error.message ??
						"Payment could not be completed.",
				);
			}
			if (result.next_action?.type === "complete") {
				await whopRef.current.payments.handleNextAction({
					clientSecret: result.next_action.client_secret,
					returnUrl: returnUrl(),
				});
			}
			if (
				result.next_action?.type === "redirect" &&
				result.next_action.destination_url
			) {
				window.location.assign(result.next_action.destination_url);
				return;
			}
			window.location.assign(returnUrl());
		} catch (failure) {
			setError(
				failure instanceof Error
					? failure.message
					: "Your payment could not be completed.",
			);
		} finally {
			setSubmitting(false);
		}
	}

	const header = (
		<header className="ck-header">
			<img
				className="ck-wordmark"
				src={STORE.wordmark.src}
				alt={STORE.wordmark.alt}
			/>
		</header>
	);

	if (!order) {
		return (
			<div className="ck">
				<style>{STYLES}</style>
				{header}
				<div className="ck-bands">
					<div className="ck-band-left">
						<div className="ck-column">
							<h1 className="ck-heading">We can't find this checkout</h1>
							<p className="ck-secure">
								This product is no longer available. Go back to the store and
								try again.
							</p>
						</div>
					</div>
					<div className="ck-band-right" />
				</div>
			</div>
		);
	}

	const originalTotal = order.lines.reduce(
		(sum, line) => sum + (line.originalPrice ?? line.price),
		0,
	);

	return (
		<div className={`ck${summaryOpen ? " ck-open" : ""}`}>
			<style>{STYLES}</style>
			{header}

			<button
				className="ck-bar"
				type="button"
				onClick={() => setSummaryOpen(!summaryOpen)}
			>
				<span className="ck-bar-label">
					Order summary
					<span className="ck-bar-chevron" aria-hidden="true">
						{summaryOpen ? "⌃" : "⌄"}
					</span>
				</span>
				<span className="ck-bar-totals">
					{originalTotal === chargedTotal ? null : (
						<p className="ck-bar-original">
							{money(originalTotal, listedCurrency)}
						</p>
					)}
					<p className="ck-bar-total">{money(chargedTotal, currency)}</p>
				</span>
			</button>

			<div className="ck-bands">
				<div className="ck-band-left">
					<div className="ck-column">
						<div
							className={`ck-section ck-express${
								expressVisible ? " ck-express-on" : ""
							}`}
						>
							<div ref={expressRef} />
							<p className="ck-or">or pay another way</p>
						</div>

						<div className="ck-section">
							<h2 className="ck-heading">Email</h2>
							<div className="ck-email-slot" ref={emailRef} />
						</div>

						<div className="ck-section">
							<h2 className="ck-heading">Property / billing address</h2>
							<div className="ck-address-slot" ref={shippingAddressRef} />
						</div>

						<div className="ck-section">
							<h2 className="ck-heading">Secure Checkout</h2>
							<p className="ck-secure">
								All transactions are secure and encrypted. Your order includes
								free returns and 24/7 access to our award-winning customer
								service
							</p>
						</div>

						<div className="ck-section">
							<div className="ck-panel">
								{panelError ? (
									<p className="ck-panel-error">{panelError}</p>
								) : mounted ? null : (
									<p className="ck-panel-state">Loading payment details…</p>
								)}
								<div hidden={!mounted || Boolean(panelError)}>
									<div className="ck-card-label">Card number</div>
									<div className="ck-card-slot" ref={cardNumberRef} />
									<div className="ck-card-row">
										<div>
											<div className="ck-card-label">
												Expiration date (MM / YY)
											</div>
											<div className="ck-card-slot" ref={cardExpiryRef} />
										</div>
										<div>
											<div className="ck-card-label">Security code</div>
											<div className="ck-card-slot" ref={cardCvcRef} />
										</div>
									</div>
									<label className="ck-billing-toggle">
										<input
											type="checkbox"
											checked={billingSameAsShipping}
											onChange={(event) =>
												setBillingSameAsShipping(event.target.checked)
											}
										/>
										Use shipping address as billing address
									</label>
									{billingSameAsShipping ? null : (
										<div className="ck-billing-fields">
											<div
												className="ck-address-slot"
												ref={billingAddressRef}
											/>
										</div>
									)}
									<p className="ck-charged">
										{STORE.taxIncluded
											? `Your card will be charged ${money(chargedTotal, currency)}, tax included.`
											: `Your card will be charged ${money(chargedTotal, currency)} plus sales tax, so the charge will be higher.`}
									</p>
								</div>
							</div>
							{error ? <p className="ck-error">{error}</p> : null}
							<button
								className="ck-submit"
								type="button"
								disabled={
									!mounted ||
									Boolean(panelError) ||
									!emailComplete ||
									!deliveryComplete ||
									!shippingSaved ||
									!billingComplete ||
									!cardComplete ||
									submitting
								}
								onClick={onCompletePurchase}
							>
								{submitting ? "Working…" : "Complete Purchase"}
							</button>
							<div className="ck-branding" ref={brandingRef} />
						</div>

						<div className="ck-policies">
							{STORE.policyLinks.map((link) => (
								<a key={link.href} href={link.href}>
									{link.label}
								</a>
							))}
						</div>
					</div>
				</div>

				<div className="ck-band-right">
					<OrderSummary
						order={order}
						total={chargedTotal}
						totalCurrency={currency}
					/>
				</div>
			</div>
		</div>
	);
}
