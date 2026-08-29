import type { ReactNode } from "react";
import {
	createRootRoute,
	HeadContent,
	Outlet,
	Scripts,
} from "@tanstack/react-router";
import { Footer } from "../components/layout/Footer";
import { Header } from "../components/layout/Header";
// This file replaces the one the scaffold generated, which is where the global
// stylesheet was imported — without this line Tailwind and the reset never load.
import styles from "../styles.css?url";

function RootDocument({ children }: { children: ReactNode }) {
	return (
		<html lang="en">
			<head>
				<HeadContent />
			</head>
			{/* Scripts belongs inside body: as a sibling of body the browser moves
			    it on parse, and the relocated nodes no longer match hydration. */}
			<body>
				{children}
				<Scripts />
			</body>
		</html>
	);
}

function RootLayout() {
	return (
		<div style={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
			<Header />
			<main style={{ flex: 1 }}>
				<Outlet />
			</main>
			<Footer />
		</div>
	);
}

export const Route = createRootRoute({
	head: () => ({
		meta: [
			{ charSet: "utf-8" },
			{ content: "width=device-width, initial-scale=1", name: "viewport" },
			{ title: "Summit Roofing Co" },
		],
		links: [{ rel: "stylesheet", href: styles }],
	}),
	component: RootLayout,
	shellComponent: RootDocument,
});
