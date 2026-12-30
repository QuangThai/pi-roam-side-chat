import "@earendil-works/design-tokens/pi.css";
import "@earendil-works/elanor-react/elanor.min.css";
import "@earendil-works/elanor-markdown/markdown.css";
import { createRoot } from "react-dom/client";
import { Bridge } from "../../host/bridge.tsx";

const root = createRoot(document.querySelector("#root"));
const fx = {
	pending: [],
	sent: [],
	working: false,
	connection: "connected",
	mount(session) {
		root.render(
			<div id="column">
				<div data-transcript={session}>Synthetic main conversation</div>
				<div data-main-foot="">
					<textarea id="main" aria-label="Main" />
					<div data-composer-footer="" />
					<Bridge
						key={`${session}-${++generation}`}
						identity={session}
						where={{ session, conversation: session }}
						focus={() => document.querySelector("#main").focus()}
					/>
				</div>
			</div>,
		);
	},
	async seed(n) {
		const { store } = fx;
		store.open();
		for (let i = 0; i < n / 2; i++) {
			store.setDraft(`Question ${i + 1}`);
			fx.answer = `Answer ${i + 1}: **synthetic** text for wrapping and scrolling. Tiếng Việt 👋\n\n- first item\n- second item`;
			await store.send();
			fx.answer = null;
		}
	},
};
window.fx = fx;
let generation = 0;
fx.mount("one");
