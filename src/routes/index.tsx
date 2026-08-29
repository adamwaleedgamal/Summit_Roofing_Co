import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import {
	COMPANY,
	FINANCING,
	PLANS,
	REVIEWS,
	SERVICES,
	TRUST_BADGES,
	type Service,
} from "../data/business";

export const Route = createFileRoute("/")({
	component: HomePage,
	head: () => ({
		meta: [
			{ title: `${COMPANY.name} — ${COMPANY.tagline}` },
			{
				name: "description",
				content: `${COMPANY.tagline} Book an inspection, request an estimate, or schedule flat-rate roof repair online.`,
			},
		],
	}),
});

function money(amount: number): string {
	return new Intl.NumberFormat("en-US", {
		style: "currency",
		currency: "USD",
		maximumFractionDigits: 0,
	}).format(amount);
}

function Stars({ count }: { count: number }) {
	return (
		<div aria-label={`${count} out of 5 stars`} style={{ color: COMPANY.brandColor }}>
			{"★".repeat(count)}
			{"☆".repeat(5 - count)}
		</div>
	);
}

function Hero() {
	return (
		<section className="relative overflow-hidden bg-neutral-900 text-white">
			<div
				className="pointer-events-none absolute inset-0 opacity-25"
				style={{
					backgroundImage: `radial-gradient(circle at 20% 20%, ${COMPANY.brandColor}, transparent 45%)`,
				}}
			/>
			<div className="relative mx-auto flex max-w-6xl flex-col gap-8 px-6 py-20 md:flex-row md:items-center md:py-28">
				<div className="flex-1">
					<p
						className="mb-4 inline-block rounded-full px-3 py-1 text-xs font-bold uppercase tracking-wide"
						style={{ backgroundColor: COMPANY.brandColor }}
					>
						{COMPANY.licenseNote}
					</p>
					<h1 className="text-4xl font-extrabold leading-tight md:text-5xl">
						{COMPANY.tagline}
					</h1>
					<p className="mt-5 max-w-lg text-lg text-neutral-300">
						Book a $149 inspection, get a flat-rate repair quote, or lock in a
						replacement project — all scheduled and paid right here, no phone
						tag required.
					</p>
					<div className="mt-8 flex flex-wrap gap-4">
						<a
							href="#estimate"
							className="rounded-full px-6 py-3 font-bold text-white"
							style={{ backgroundColor: COMPANY.brandColor }}
						>
							Request a free estimate
						</a>
						<a
							href={`/checkout/${PLANS.inspection.planId}`}
							className="rounded-full border border-white/30 px-6 py-3 font-bold text-white hover:bg-white/10"
						>
							Book inspection — {money(PLANS.inspection.price)}
						</a>
					</div>
					<div className="mt-10 flex flex-wrap gap-x-8 gap-y-2 text-sm text-neutral-400">
						{TRUST_BADGES.map((badge) => (
							<span key={badge}>✓ {badge}</span>
						))}
					</div>
				</div>
			</div>
		</section>
	);
}

function ServiceCard({ service }: { service: Service }) {
	const [open, setOpen] = useState(false);
	const plan = service.planKey ? PLANS[service.planKey] : null;

	function handleToggle() {
		const next = !open;
		setOpen(next);
		if (next) {
			window.whop?.track("service_viewed", {
				value: plan?.price,
				currency: plan ? "USD" : undefined,
			});
		}
	}

	return (
		<div className="flex flex-col rounded-2xl border border-neutral-200 bg-white p-6 shadow-sm">
			<h3 className="text-xl font-bold text-neutral-900">{service.title}</h3>
			<p className="mt-2 text-neutral-600">{service.summary}</p>

			<button
				type="button"
				onClick={handleToggle}
				className="mt-4 self-start text-sm font-semibold underline"
				style={{ color: COMPANY.brandColor }}
			>
				{open ? "Hide details" : "What's included"}
			</button>

			{open ? (
				<ul className="mt-3 space-y-1.5 text-sm text-neutral-600">
					{service.details.map((detail) => (
						<li key={detail}>• {detail}</li>
					))}
				</ul>
			) : null}

			<div className="mt-6 flex-1" />

			{plan ? (
				<a
					href={`/checkout/${plan.planId}`}
					className="mt-4 rounded-full px-5 py-2.5 text-center font-semibold text-white"
					style={{ backgroundColor: COMPANY.brandColor }}
				>
					{plan.cta} — {money(plan.price)}
				</a>
			) : (
				<a
					href="#estimate"
					className="mt-4 rounded-full border-2 px-5 py-2.5 text-center font-semibold"
					style={{ borderColor: COMPANY.brandColor, color: COMPANY.brandColor }}
				>
					Get a free quote
				</a>
			)}
		</div>
	);
}

function Services() {
	return (
		<section id="services" className="mx-auto max-w-6xl px-6 py-20">
			<div className="mb-10 max-w-2xl">
				<h2 className="text-3xl font-extrabold text-neutral-900">
					Roofing services
				</h2>
				<p className="mt-3 text-neutral-600">
					Every job starts with a clear price. Book the flat-rate work
					directly, or get a custom quote for a full replacement.
				</p>
			</div>
			<div className="grid gap-6 md:grid-cols-3">
				{SERVICES.map((service) => (
					<ServiceCard key={service.id} service={service} />
				))}
			</div>
		</section>
	);
}

function ServiceArea() {
	return (
		<section id="service-area" className="bg-neutral-50 py-20">
			<div className="mx-auto grid max-w-6xl gap-10 px-6 md:grid-cols-2 md:items-center">
				<div>
					<h2 className="text-3xl font-extrabold text-neutral-900">
						{COMPANY.serviceAreaTitle}
					</h2>
					<p className="mt-3 max-w-md text-neutral-600">
						{COMPANY.serviceAreaRadius} Not sure if you're in range? Request an
						estimate and we'll confirm within the hour.
					</p>
				</div>
				<div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
					{COMPANY.serviceArea.map((city) => (
						<div
							key={city}
							className="rounded-lg border border-neutral-200 bg-white px-4 py-3 text-center text-sm font-semibold text-neutral-700"
						>
							{city}
						</div>
					))}
				</div>
			</div>
		</section>
	);
}

function DepositCta() {
	const plan = PLANS.deposit;
	return (
		<section
			id="deposit"
			className="mx-auto max-w-6xl px-6 py-16"
		>
			<div
				className="flex flex-col items-center gap-5 rounded-3xl border-2 px-8 py-12 text-center"
				style={{ borderColor: COMPANY.brandColor }}
			>
				<span
					className="rounded-full px-3 py-1 text-xs font-bold uppercase tracking-wide text-white"
					style={{ backgroundColor: COMPANY.brandColor }}
				>
					Ready to book?
				</span>
				<h2 className="text-3xl font-extrabold text-neutral-900">
					Reserve your project with a {money(plan.price)} deposit
				</h2>
				<p className="max-w-xl text-neutral-600">{plan.blurb}</p>
				<a
					href={`/checkout/${plan.planId}`}
					onClick={() =>
						window.whop?.track("deposit_started", {
							value: plan.price,
							currency: "USD",
						})
					}
					className="rounded-full px-8 py-4 text-lg font-bold text-white"
					style={{ backgroundColor: COMPANY.brandColor }}
				>
					Pay {money(plan.price)} project deposit
				</a>
			</div>
		</section>
	);
}

function Financing() {
	return (
		<section id="financing" className="mx-auto max-w-6xl px-6 py-20">
			<div
				className="flex flex-col gap-8 rounded-3xl px-8 py-12 text-white md:flex-row md:items-center md:justify-between"
				style={{ backgroundColor: COMPANY.brandColorDark }}
			>
				<div className="max-w-xl">
					<h2 className="text-3xl font-extrabold">{FINANCING.headline}</h2>
					<p className="mt-3 text-white/85">{FINANCING.body}</p>
				</div>
				<a
					href={`/checkout/${PLANS.deposit.planId}`}
					onClick={() =>
						window.whop?.track("deposit_started", {
							value: PLANS.deposit.price,
							currency: "USD",
						})
					}
					className="shrink-0 rounded-full bg-white px-6 py-3 text-center font-bold"
					style={{ color: COMPANY.brandColorDark }}
				>
					{FINANCING.cta}
				</a>
			</div>
		</section>
	);
}

function Reviews() {
	return (
		<section id="reviews" className="bg-neutral-50 py-20">
			<div className="mx-auto max-w-6xl px-6">
				<h2 className="text-3xl font-extrabold text-neutral-900">
					What homeowners say
				</h2>
				<div className="mt-10 grid gap-6 md:grid-cols-3">
					{REVIEWS.map((review) => (
						<div
							key={review.name}
							className="rounded-2xl border border-neutral-200 bg-white p-6 shadow-sm"
						>
							<Stars count={review.rating} />
							<p className="mt-4 text-neutral-700">"{review.quote}"</p>
							<p className="mt-4 text-sm font-semibold text-neutral-900">
								{review.name}
							</p>
							<p className="text-sm text-neutral-500">{review.location}</p>
						</div>
					))}
				</div>
			</div>
		</section>
	);
}

const SERVICE_OPTIONS = [
	{ value: "inspection", label: "Roof inspection" },
	{ value: "repair", label: "Roof repair" },
	{ value: "replacement", label: "Roof replacement quote" },
	{ value: "other", label: "Not sure / other" },
];

function EstimateForm() {
	const [phone, setPhone] = useState("");
	const [address, setAddress] = useState("");
	const [serviceId, setServiceId] = useState("inspection");
	const [message, setMessage] = useState("");

	function onSubmit(event: React.FormEvent) {
		event.preventDefault();
		const service = SERVICES.find((item) => item.id === serviceId);
		const price = service?.planKey ? PLANS[service.planKey].price : undefined;

		window.localStorage.setItem(
			"pending_estimate",
			JSON.stringify({ phone, address, serviceId, message, price }),
		);

		window.location.href = `/api/oauth/login?redirect_to=${encodeURIComponent("/estimate/complete")}`;
	}

	return (
		<section id="estimate" className="mx-auto max-w-3xl px-6 py-20">
			<div className="text-center">
				<h2 className="text-3xl font-extrabold text-neutral-900">
					Request a free estimate
				</h2>
				<p className="mt-3 text-neutral-600">
					Tell us about the job. We'll confirm with Whop — the same account
					you use to sign in — so your request lands directly with our team.
				</p>
			</div>

			<form
				onSubmit={onSubmit}
				className="mt-10 grid gap-5 rounded-2xl border border-neutral-200 bg-white p-8 shadow-sm md:grid-cols-2"
			>
				<div className="md:col-span-1">
					<label className="block text-sm font-medium text-neutral-700">
						Phone number
					</label>
					<input
						required
						value={phone}
						onChange={(event) => setPhone(event.target.value)}
						placeholder="(555) 019-4420"
						className="mt-1 w-full rounded-md border border-neutral-300 px-3 py-2 text-sm"
					/>
				</div>

				<div className="md:col-span-1">
					<label className="block text-sm font-medium text-neutral-700">
						What do you need?
					</label>
					<select
						value={serviceId}
						onChange={(event) => setServiceId(event.target.value)}
						className="mt-1 w-full rounded-md border border-neutral-300 px-3 py-2 text-sm"
					>
						{SERVICE_OPTIONS.map((option) => (
							<option key={option.value} value={option.value}>
								{option.label}
							</option>
						))}
					</select>
				</div>

				<div className="md:col-span-2">
					<label className="block text-sm font-medium text-neutral-700">
						Property address
					</label>
					<input
						required
						value={address}
						onChange={(event) => setAddress(event.target.value)}
						placeholder="123 Main St, Denver, CO"
						className="mt-1 w-full rounded-md border border-neutral-300 px-3 py-2 text-sm"
					/>
				</div>

				<div className="md:col-span-2">
					<label className="block text-sm font-medium text-neutral-700">
						Anything else we should know?
					</label>
					<textarea
						value={message}
						onChange={(event) => setMessage(event.target.value)}
						rows={3}
						placeholder="A skylight is leaking after last week's storm…"
						className="mt-1 w-full rounded-md border border-neutral-300 px-3 py-2 text-sm"
					/>
				</div>

				<div className="md:col-span-2">
					<button
						type="submit"
						className="w-full rounded-full py-3 font-bold text-white"
						style={{ backgroundColor: COMPANY.brandColor }}
					>
						Continue with Whop to submit
					</button>
					<p className="mt-3 text-center text-xs text-neutral-500">
						We use Whop to verify every request — you'll sign in (or create a
						free account in seconds) and land right back here.
					</p>
				</div>
			</form>
		</section>
	);
}

function HomePage() {
	return (
		<>
			<Hero />
			<Services />
			<DepositCta />
			<ServiceArea />
			<Financing />
			<Reviews />
			<EstimateForm />
		</>
	);
}
