import { COMPANY } from "../../data/business";

export function Footer() {
	return (
		<footer className="border-t border-neutral-200 bg-neutral-50">
			<div className="mx-auto max-w-6xl px-6 py-10 text-sm text-neutral-600">
				<div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
					<div>
						<p className="font-bold text-neutral-900">{COMPANY.name}</p>
						<p className="mt-1">{COMPANY.licenseNote}</p>
					</div>
					<div className="flex flex-col gap-1 md:items-end">
						<a href={COMPANY.phoneHref} className="hover:text-neutral-900">
							{COMPANY.phone}
						</a>
						<a href={`mailto:${COMPANY.email}`} className="hover:text-neutral-900">
							{COMPANY.email}
						</a>
					</div>
				</div>
				<p className="mt-6 text-xs text-neutral-400">
					&copy; {new Date().getFullYear()} {COMPANY.name}. Payments processed
					securely on Whop.
				</p>
			</div>
		</footer>
	);
}
