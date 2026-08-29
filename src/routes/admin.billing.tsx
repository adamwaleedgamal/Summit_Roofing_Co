import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import {
	createFinalInvoice,
	listMemberPaymentMethods,
} from "../server/business";

// Internal tool, not linked from the public site: reached directly at
// /admin/billing. Demonstrates the last mile of the deposit -> job -> final
// invoice flow — billing the remaining balance once a job is complete, either
// by auto-charging the card saved at deposit checkout (Invoices API,
// collection_method: "charge_automatically") or emailing the customer an
// invoice to pay themselves (collection_method: "send_invoice").
export const Route = createFileRoute("/admin/billing")({
	component: AdminBilling,
	head: () => ({ meta: [{ title: "Bill final balance — internal" }] }),
});

type PaymentMethod = { id: string; brand: string; last4: string | null };

function AdminBilling() {
	const [memberId, setMemberId] = useState("");
	const [amount, setAmount] = useState("2500");
	const [description, setDescription] = useState(
		"Final balance — roofing project",
	);
	const [methods, setMethods] = useState<PaymentMethod[] | null>(null);
	const [selectedMethod, setSelectedMethod] = useState("");
	const [collectionMethod, setCollectionMethod] = useState<
		"charge_automatically" | "send_invoice"
	>("charge_automatically");
	const [loadingMethods, setLoadingMethods] = useState(false);
	const [submitting, setSubmitting] = useState(false);
	const [result, setResult] = useState<{
		id: string;
		status: string;
		payOnlineUrl: string | null;
		number: string;
	} | null>(null);
	const [error, setError] = useState<string | null>(null);

	async function loadMethods() {
		if (!memberId.trim()) return;
		setLoadingMethods(true);
		setError(null);
		try {
			const found = await listMemberPaymentMethods({
				data: { memberId: memberId.trim() },
			});
			setMethods(found);
			setSelectedMethod(found[0]?.id ?? "");
		} catch (failure) {
			setError(
				failure instanceof Error ? failure.message : "Could not load payment methods.",
			);
		} finally {
			setLoadingMethods(false);
		}
	}

	async function onSubmit(event: React.FormEvent) {
		event.preventDefault();
		setSubmitting(true);
		setError(null);
		setResult(null);
		try {
			const invoice = await createFinalInvoice({
				data: {
					memberId: memberId.trim(),
					amount: Number(amount),
					description,
					collectionMethod,
					paymentMethodId:
						collectionMethod === "charge_automatically" ? selectedMethod : undefined,
				},
			});
			setResult(invoice);
		} catch (failure) {
			setError(
				failure instanceof Error ? failure.message : "Could not create invoice.",
			);
		} finally {
			setSubmitting(false);
		}
	}

	return (
		<section className="mx-auto max-w-xl px-6 py-16">
			<h1 className="text-xl font-bold text-neutral-900">
				Bill final balance
			</h1>
			<p className="mt-2 text-sm text-neutral-600">
				Internal tool. Charges the remaining balance on a job through the
				Whop Invoices API — either against the card saved during the deposit
				checkout, or by emailing the customer an invoice to pay themselves.
			</p>

			<form onSubmit={onSubmit} className="mt-8 space-y-5">
				<div>
					<label className="block text-sm font-medium text-neutral-700">
						Member ID (mber_...)
					</label>
					<div className="mt-1 flex gap-2">
						<input
							value={memberId}
							onChange={(event) => setMemberId(event.target.value)}
							placeholder="mber_xxxxxxxx"
							className="w-full rounded-md border border-neutral-300 px-3 py-2 text-sm"
						/>
						<button
							type="button"
							onClick={loadMethods}
							disabled={loadingMethods || !memberId.trim()}
							className="shrink-0 rounded-md border border-neutral-300 px-3 py-2 text-sm font-medium disabled:opacity-50"
						>
							{loadingMethods ? "Loading…" : "Find saved cards"}
						</button>
					</div>
				</div>

				<div>
					<label className="block text-sm font-medium text-neutral-700">
						Description
					</label>
					<input
						value={description}
						onChange={(event) => setDescription(event.target.value)}
						className="mt-1 w-full rounded-md border border-neutral-300 px-3 py-2 text-sm"
					/>
				</div>

				<div>
					<label className="block text-sm font-medium text-neutral-700">
						Amount (USD)
					</label>
					<input
						type="number"
						min="1"
						step="0.01"
						value={amount}
						onChange={(event) => setAmount(event.target.value)}
						className="mt-1 w-full rounded-md border border-neutral-300 px-3 py-2 text-sm"
					/>
				</div>

				<fieldset className="space-y-2">
					<legend className="text-sm font-medium text-neutral-700">
						Collect by
					</legend>
					<label className="flex items-center gap-2 text-sm">
						<input
							type="radio"
							checked={collectionMethod === "charge_automatically"}
							onChange={() => setCollectionMethod("charge_automatically")}
						/>
						Auto-charge the card saved at deposit checkout
					</label>
					<label className="flex items-center gap-2 text-sm">
						<input
							type="radio"
							checked={collectionMethod === "send_invoice"}
							onChange={() => setCollectionMethod("send_invoice")}
						/>
						Email the customer an invoice to pay manually
					</label>
				</fieldset>

				{collectionMethod === "charge_automatically" ? (
					<div>
						<label className="block text-sm font-medium text-neutral-700">
							Saved payment method
						</label>
						<select
							value={selectedMethod}
							onChange={(event) => setSelectedMethod(event.target.value)}
							className="mt-1 w-full rounded-md border border-neutral-300 px-3 py-2 text-sm"
						>
							<option value="">Select a card…</option>
							{(methods ?? []).map((method) => (
								<option key={method.id} value={method.id}>
									{method.brand}
									{method.last4 ? ` •••• ${method.last4}` : ""} ({method.id})
								</option>
							))}
						</select>
						{methods && methods.length === 0 ? (
							<p className="mt-1 text-xs text-neutral-500">
								No saved cards found for this member. They need to check out the
								deposit plan first — it saves their card automatically.
							</p>
						) : null}
					</div>
				) : null}

				{error ? <p className="text-sm text-red-600">{error}</p> : null}

				<button
					type="submit"
					disabled={
						submitting ||
						!memberId.trim() ||
						(collectionMethod === "charge_automatically" && !selectedMethod)
					}
					className="w-full rounded-md bg-neutral-900 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
				>
					{submitting ? "Creating invoice…" : "Create & send final invoice"}
				</button>
			</form>

			{result ? (
				<div className="mt-8 rounded-md border border-green-200 bg-green-50 p-4 text-sm text-green-900">
					<p className="font-semibold">Invoice {result.number} created.</p>
					<p className="mt-1">Status: {result.status}</p>
					{result.payOnlineUrl ? (
						<p className="mt-1">
							Pay online:{" "}
							<a className="underline" href={result.payOnlineUrl}>
								{result.payOnlineUrl}
							</a>
						</p>
					) : null}
				</div>
			) : null}
		</section>
	);
}
