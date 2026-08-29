import { createFileRoute, Link } from "@tanstack/react-router";
import { COMPANY } from "../data/business";

export const Route = createFileRoute("/order-complete")({
	component: OrderComplete,
	validateSearch: (search: Record<string, unknown>) => ({
		status: typeof search.status === "string" ? search.status : undefined,
		payment_id:
			typeof search.payment_id === "string" ? search.payment_id : undefined,
	}),
	head: () => ({ meta: [{ title: `Order complete — ${COMPANY.name}` }] }),
});

function OrderComplete() {
	const { status, payment_id } = Route.useSearch();
	const succeeded = status !== "error";

	return (
		<section className="mx-auto flex min-h-[60vh] max-w-xl flex-col items-center justify-center px-6 py-24 text-center">
			{succeeded ? (
				<>
					<h1 className="text-2xl font-bold text-neutral-900">
						Payment received — thank you.
					</h1>
					<p className="mt-3 text-neutral-600">
						We've got your booking. A member of the {COMPANY.name} team will
						reach out to confirm scheduling.
					</p>
					{payment_id ? (
						<p className="mt-2 text-xs text-neutral-400">
							Reference: {payment_id}
						</p>
					) : null}
				</>
			) : (
				<>
					<h1 className="text-2xl font-bold text-neutral-900">
						That payment didn't go through.
					</h1>
					<p className="mt-3 text-neutral-600">
						No charge was made. Head back and try again, or call us directly at{" "}
						{COMPANY.phone}.
					</p>
				</>
			)}
			<Link
				to="/"
				className="mt-8 rounded-full px-6 py-3 font-semibold text-white"
				style={{ backgroundColor: COMPANY.brandColor }}
			>
				Back to home
			</Link>
		</section>
	);
}
