// Everything that makes this template *this* roofing company lives here.
// Swap the company name, services, plan ids, and copy in this one file — no
// route or component needs to change to re-skin the template for a new client.

export const COMPANY = {
	name: "Summit Roofing Co",
	tagline: "Straight-talking roof repair, replacement, and inspection.",
	phone: "(555) 019-4420",
	phoneHref: "tel:+15550194420",
	email: "hello@summitroofing.example",
	brandColor: "#c1440e",
	brandColorDark: "#8f3209",
	pageBackground: "#fffaf6",
	serviceAreaTitle: "Where we work",
	serviceArea: [
		"Denver, CO",
		"Aurora, CO",
		"Lakewood, CO",
		"Arvada, CO",
		"Westminster, CO",
		"Centennial, CO",
	],
	serviceAreaRadius: "Serving a 40-mile radius around the Denver metro area.",
	licenseNote: "Licensed & insured — CO Roofing License #RC-88213",
};

// The three real Whop plans this template sells. IDs come from the products
// and plans created in Whop; only this block needs to change to point the
// same pages at a different business's pricing.
export const PLANS = {
	inspection: {
		planId: "plan_Ho6Zl7WWLHqqV",
		productId: "prod_ZkrjdCakaVCvU",
		title: "Roof Inspection",
		price: 149,
		blurb:
			"A certified technician inspects your roof and hands you a written report — no obligation to book anything after.",
		cta: "Book an inspection",
	},
	deposit: {
		planId: "plan_ojmkZdY293asw",
		productId: "prod_WB5QstWwqjdEg",
		title: "Roofing Project Deposit",
		price: 500,
		blurb:
			"Lock in your spot on the schedule. Fully credited toward your final invoice once the job wraps.",
		cta: "Pay project deposit",
	},
	service: {
		planId: "plan_2K6E1bMebdxg8",
		productId: "prod_vdyT1BgEWZMTB",
		title: "Flat-Rate Roof Repair",
		price: 2500,
		blurb:
			"Flat-rate repair covering shingle replacement, leak sealing, flashing, and minor structural fixes.",
		cta: "Book flat-rate repair",
	},
} as const;

export type PlanKey = keyof typeof PLANS;

export type Service = {
	id: string;
	title: string;
	summary: string;
	details: string[];
	planKey: PlanKey | null;
	quoteOnly?: boolean;
};

export const SERVICES: Service[] = [
	{
		id: "repair",
		title: "Roof Repair",
		summary:
			"Fast fixes for leaks, missing shingles, and storm damage — most jobs booked at our flat rate.",
		details: [
			"Shingle & flashing repair",
			"Leak diagnosis and sealing",
			"Storm & wind damage patching",
			"Gutter and vent boot fixes",
		],
		planKey: "service",
	},
	{
		id: "replacement",
		title: "Roof Replacement",
		summary:
			"Full tear-off and replacement, priced after a free on-site inspection scopes the job.",
		details: [
			"Complete tear-off & disposal",
			"Architectural or 3-tab shingles",
			"Underlayment & ice-and-water shield",
			"Manufacturer-backed warranty",
		],
		planKey: null,
		quoteOnly: true,
	},
	{
		id: "inspection",
		title: "Roof Inspection",
		summary:
			"A detailed, photo-documented inspection — the fastest way to know exactly what your roof needs.",
		details: [
			"Full roof & attic walkthrough",
			"Photo-documented findings",
			"Remaining lifespan estimate",
			"Written report within 24 hours",
		],
		planKey: "inspection",
	},
];

export const REVIEWS = [
	{
		name: "Marcus T.",
		location: "Aurora, CO",
		rating: 5,
		quote:
			"Showed up on time, found the leak in twenty minutes, fixed it same day. Wish every contractor worked this way.",
	},
	{
		name: "Diane K.",
		location: "Lakewood, CO",
		rating: 5,
		quote:
			"The inspection report was more thorough than the one from our insurance adjuster. Easy to book, easy to pay.",
	},
	{
		name: "Ray & Priya S.",
		location: "Westminster, CO",
		rating: 5,
		quote:
			"Financing option meant we could replace the whole roof this year instead of patching it again. Crew was clean and fast.",
	},
];

export const FINANCING = {
	headline: "Buy now, pay over time",
	body: "Approved customers can spread the cost of a full roof replacement or repair over monthly payments through Whop's checkout — no separate application, no leaving this site.",
	cta: "Ask about financing",
};

export const TRUST_BADGES = [
	"Licensed & insured",
	"5-year workmanship warranty",
	"Local, Denver-based crews",
	"Same-week scheduling",
];
