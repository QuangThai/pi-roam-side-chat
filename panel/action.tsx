import { IconButton } from "@earendil-works/elanor-react";
import type { ReactNode } from "react";

export function Action({ label, run, children }: { label: string; run: () => void; children: ReactNode }) {
	return (
		<IconButton hierarchy="tertiary" title={label} aria-label={label} onClick={run}>
			{children}
		</IconButton>
	);
}
