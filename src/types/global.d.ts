export {};

declare global {
	interface Window {
		whop?: {
			track: (event: string, data?: Record<string, unknown>) => void;
		};
	}
}
