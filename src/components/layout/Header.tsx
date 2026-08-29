import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { COMPANY, PLANS } from "../../data/business";

// Absolute paths, not bare "#hash" fragments — a bare "#services" only
// scrolls when the browser is already showing the homepage's own DOM. From
// any other page (checkout, order-complete, estimate/complete) there is no
// element with that id on screen, so the click silently does nothing. A
// leading "/" makes every link a real navigation to the homepage section,
// from anywhere on the site.
const navLinks = [
	{ label: "Services", href: "/#services" },
	// Goes straight to the real checkout for the deposit plan — not just to
	// the homepage's deposit section — so this link always lands the visitor
	// exactly one click from paying, from any page on the site.
	{ label: "$500 Deposit", href: `/checkout/${PLANS.deposit.planId}` },
	{ label: "Service area", href: "/#service-area" },
	{ label: "Financing", href: "/#financing" },
	{ label: "Reviews", href: "/#reviews" },
	{ label: "Get an estimate", href: "/#estimate" },
];

export function Header() {
	const [menuOpen, setMenuOpen] = useState(false);

	return (
		<header className="sticky top-0 z-40 border-b border-neutral-200 bg-white/95 backdrop-blur">
			<div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
				<Link
					to="/"
					className="flex items-center gap-2 font-extrabold tracking-tight text-neutral-900"
				>
					<span
						className="flex h-8 w-8 items-center justify-center rounded-md text-sm font-black text-white"
						style={{ backgroundColor: COMPANY.brandColor }}
					>
						{COMPANY.name.charAt(0)}
					</span>
					{COMPANY.name}
				</Link>
				<nav className="hidden items-center gap-6 text-sm font-medium text-neutral-600 md:flex">
					{navLinks.map((link) => (
						<a key={link.href} href={link.href} className="hover:text-neutral-900">
							{link.label}
						</a>
					))}
				</nav>
				<div className="flex items-center gap-2">
					<a
						href={COMPANY.phoneHref}
						className="hidden rounded-full px-4 py-2 text-sm font-semibold text-white sm:inline-block"
						style={{ backgroundColor: COMPANY.brandColor }}
					>
						Call {COMPANY.phone}
					</a>
					<a
						href={COMPANY.phoneHref}
						aria-label={`Call ${COMPANY.phone}`}
						className="inline-flex h-10 w-10 items-center justify-center rounded-full text-white sm:hidden"
						style={{ backgroundColor: COMPANY.brandColor }}
					>
						<PhoneIcon />
					</a>
					<button
						type="button"
						aria-label={menuOpen ? "Close menu" : "Open menu"}
						aria-expanded={menuOpen}
						onClick={() => setMenuOpen((open) => !open)}
						className="flex h-10 w-10 items-center justify-center rounded-md border border-neutral-200 text-neutral-700 md:hidden"
					>
						{menuOpen ? <CloseIcon /> : <MenuIcon />}
					</button>
				</div>
			</div>

			{menuOpen ? (
				<nav className="border-t border-neutral-200 bg-white px-6 py-4 md:hidden">
					<ul className="flex flex-col gap-1">
						{navLinks.map((link) => (
							<li key={link.href}>
								<a
									href={link.href}
									onClick={() => setMenuOpen(false)}
									className="block rounded-md px-2 py-2.5 text-base font-medium text-neutral-700 hover:bg-neutral-50"
								>
									{link.label}
								</a>
							</li>
						))}
					</ul>
				</nav>
			) : null}
		</header>
	);
}

function MenuIcon() {
	return (
		<svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true">
			<path
				d="M3 5.5h14M3 10h14M3 14.5h14"
				stroke="currentColor"
				strokeWidth="1.6"
				strokeLinecap="round"
			/>
		</svg>
	);
}

function CloseIcon() {
	return (
		<svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true">
			<path
				d="M5 5l10 10M15 5L5 15"
				stroke="currentColor"
				strokeWidth="1.6"
				strokeLinecap="round"
			/>
		</svg>
	);
}

function PhoneIcon() {
	return (
		<svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
			<path
				d="M3.2 2h2.1l1 3-1.5 1.2a8.5 8.5 0 0 0 4 4l1.2-1.5 3 1v2.1c0 .8-.7 1.4-1.5 1.3A11.5 11.5 0 0 1 2 3.5c0-.8.5-1.4 1.2-1.5Z"
				stroke="currentColor"
				strokeWidth="1.2"
				strokeLinejoin="round"
			/>
		</svg>
	);
}
