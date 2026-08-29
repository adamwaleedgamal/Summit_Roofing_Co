import { createServerFn } from "@tanstack/react-start";
import Whop from "@whop/sdk";
import { PLANS } from "../data/business";
import { currentUser } from "../lib/session";

// Nothing here may be reached from a route's module scope — only from inside
// a createServerFn handler. The runtime injects this app's own company
// credential onto every request this client makes as it leaves the sandbox.
function whopClient(): Whop {
	return new Whop({
		apiKey: process.env.WHOP_API_KEY ?? "",
		baseURL: `${process.env.WHOP_API_ORIGIN ?? "https://api.whop.com"}/api/v1`,
	});
}

// --- Estimate form -> Leads API -------------------------------------------
//
// The Leads API requires a real Whop user_id — there is no "create a user
// from a bare email" endpoint reachable with a company key — so the estimate
// form sends the visitor through "Continue with Whop" first (see
// /api/oauth/login and /api/oauth/callback). This runs after that redirect,
// reading the signed-in visitor from their session cookie.

export type EstimateInput = {
	phone: string;
	address: string;
	serviceId: string;
	message: string;
	referrer?: string;
};

export const submitEstimate = createServerFn({ method: "POST" })
	.inputValidator((input: EstimateInput) => input)
	.handler(async ({ data }) => {
		const user = await currentUser();
		if (!user) {
			throw new Error("not_signed_in");
		}

		const productId =
			data.serviceId === "inspection"
				? PLANS.inspection.productId
				: data.serviceId === "service"
					? PLANS.service.productId
					: null;

		const lead = await whopClient().leads.create({
			company_id: process.env.WHOP_ACCOUNT_ID ?? "",
			user_id: user.sub,
			product_id: productId ?? undefined,
			referrer: data.referrer ?? null,
			metadata: {
				phone: data.phone,
				property_address: data.address,
				service_requested: data.serviceId,
				message: data.message,
			},
		});

		return { leadId: lead.id };
	});

export const getSessionUser = createServerFn({ method: "GET" }).handler(
	async () => {
		const user = await currentUser();
		return user ? { name: user.name ?? user.preferred_username ?? "there" } : null;
	},
);

// --- Admin: bill the final balance via the Invoices API -------------------
// A small internal tool demonstrating the deposit -> job -> final invoice
// flow. Not linked from the public site; reached directly at /admin/billing.

export type FinalInvoiceInput = {
	memberId: string;
	amount: number;
	description: string;
	collectionMethod: "charge_automatically" | "send_invoice";
	paymentMethodId?: string;
};

export const listMemberPaymentMethods = createServerFn({ method: "GET" })
	.inputValidator((input: { memberId: string }) => input)
	.handler(async ({ data }) => {
		const client = whopClient();
		const methods = await client.paymentMethods.list({
			member_id: data.memberId,
		});
		return methods.data.map((method) => {
			// The response is a union keyed by `typename` — only the card variant
			// carries card details, so narrow before reading them.
			const card =
				method.typename === "CardPaymentMethod"
					? (method as { card: { brand: string; last4: string } }).card
					: null;
			return {
				id: method.id,
				brand: card?.brand ?? method.payment_method_type ?? "card",
				last4: card?.last4 ?? null,
			};
		});
	});

export const createFinalInvoice = createServerFn({ method: "POST" })
	.inputValidator((input: FinalInvoiceInput) => input)
	.handler(async ({ data }) => {
		const client = whopClient();

		const invoice = await client.invoices.create({
			company_id: process.env.WHOP_ACCOUNT_ID ?? "",
			member_id: data.memberId,
			product_id: PLANS.service.productId,
			collection_method: data.collectionMethod,
			payment_method_id:
				data.collectionMethod === "charge_automatically"
					? data.paymentMethodId
					: undefined,
			due_date:
				data.collectionMethod === "send_invoice"
					? new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString()
					: undefined,
			plan: {
				plan_type: "one_time",
				initial_price: data.amount,
				description: data.description,
			},
			line_items: [
				{ label: data.description, quantity: 1, unit_price: data.amount },
			],
		});

		// `pay_online_url` is in the live API response (confirmed via the API
		// schema) but missing from this pinned SDK's `Invoice` type.
		const withPayUrl = invoice as typeof invoice & {
			pay_online_url: string | null;
		};

		return {
			id: invoice.id,
			status: invoice.status,
			payOnlineUrl: withPayUrl.pay_online_url,
			number: invoice.number,
		};
	});
