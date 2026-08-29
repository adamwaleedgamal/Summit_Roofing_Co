import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { COMPANY } from "../data/business";
import { submitEstimate } from "../server/business";

export const Route = createFileRoute("/estimate/complete")({
	component: EstimateComplete,
	head: () => ({ meta: [{ title: `Estimate request — ${COMPANY.name}` }] }),
});

type Status = "working" | "done" | "error" | "empty";

function EstimateComplete() {
	const [status, setStatus] = useState<Status>("working");
	const [errorMessage, setErrorMessage] = useState<string | null>(null);

	useEffect(() => {
		const raw = window.localStorage.getItem("pending_estimate");
		if (!raw) {
			setStatus("empty");
			return;
		}

		let payload: {
			phone: string;
			address: string;
			serviceId: string;
			message: string;
			price?: number;
		};
		try {
			payload = JSON.parse(raw);
		} catch {
			setStatus("empty");
			return;
		}

		submitEstimate({
			data: {
				phone: payload.phone,
				address: payload.address,
				serviceId: payload.serviceId,
				message: payload.message,
				referrer: document.referrer || window.location.origin,
			},
		})
			.then(() => {
				window.localStorage.removeItem("pending_estimate");
				window.whop?.track("estimate_requested", {
					value: payload.price,
					currency: payload.price ? "USD" : undefined,
				});
				setStatus("done");
			})
			.catch((failure: Error) => {
				setErrorMessage(failure.message);
				setStatus("error");
			});
	}, []);

	return (
		<section className="mx-auto flex min-h-[60vh] max-w-xl flex-col items-center justify-center px-6 py-24 text-center">
			{status === "working" ? (
				<p className="text-neutral-600">Submitting your estimate request…</p>
			) : null}

			{status === "done" ? (
				<>
					<h1 className="text-2xl font-bold text-neutral-900">
						Request received.
					</h1>
					<p className="mt-3 text-neutral-600">
						Thanks — a member of the {COMPANY.name} team will call or email you
						within one business day to schedule your visit.
					</p>
					<Link
						to="/"
						className="mt-8 rounded-full px-6 py-3 font-semibold text-white"
						style={{ backgroundColor: COMPANY.brandColor }}
					>
						Back to home
					</Link>
				</>
			) : null}

			{status === "error" ? (
				<>
					<h1 className="text-2xl font-bold text-neutral-900">
						We couldn't submit that.
					</h1>
					<p className="mt-3 text-neutral-600">
						{errorMessage === "not_signed_in"
							? "Your Whop session expired before we could finish. Please try again."
							: (errorMessage ?? "Something went wrong.")}
					</p>
					<Link
						to="/"
						className="mt-8 rounded-full px-6 py-3 font-semibold text-white"
						style={{ backgroundColor: COMPANY.brandColor }}
					>
						Back to home
					</Link>
				</>
			) : null}

			{status === "empty" ? (
				<>
					<h1 className="text-2xl font-bold text-neutral-900">
						Nothing to submit.
					</h1>
					<p className="mt-3 text-neutral-600">
						Head back and fill out the estimate form to get started.
					</p>
					<Link
						to="/"
						className="mt-8 rounded-full px-6 py-3 font-semibold text-white"
						style={{ backgroundColor: COMPANY.brandColor }}
					>
						Back to home
					</Link>
				</>
			) : null}
		</section>
	);
}
