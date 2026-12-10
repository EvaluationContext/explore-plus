import { useEffect, useRef } from "react";
import type { RunMessage } from "@/app/store";
import { Icon, type IconName } from "@/layout/Icon";

const KINDS: Readonly<Record<RunMessage["kind"], { label: string; icon: IconName; tone: "ok" | "err" | "warn" }>> = {
    success: { label: "Succeeded", icon: "check", tone: "ok" },
    dax: { label: "Query error", icon: "warn", tone: "err" },
    service: { label: "Service error", icon: "warn", tone: "err" },
    tooLarge: { label: "Result too large", icon: "warn", tone: "err" },
    network: { label: "Network error", icon: "warn", tone: "err" },
    timeout: { label: "Timed out", icon: "warn", tone: "err" },
    // Stopping the wait is the viewer's own doing, so it is not dressed as a failure.
    cancelled: { label: "Cancelled", icon: "stop", tone: "warn" },
};

const TIME = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
const DATE_TIME = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "medium" });

/** What happened on each run in this tab, oldest first, so the newest is at the bottom as in a log. */
export function MessagesView({ messages }: { messages: readonly RunMessage[] }) {
    const listRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const list = listRef.current;
        if (list) list.scrollTop = list.scrollHeight;
    }, [messages]);

    return (
        <div className="xp-res-messages" ref={listRef} role="log" aria-label="Messages" data-testid="messages">
            {messages.length === 0 && <div className="xp-placeholder">What happens on each run will be listed here.</div>}
            {messages.map((message, index) => {
                const kind = KINDS[message.kind];
                const at = new Date(message.at);
                return (
                    <div key={index} className={`xp-res-msg ${kind.tone}`} data-testid="message" data-kind={message.kind} data-source={message.source ?? "query"}>
                        <Icon name={kind.icon} size={14} />
                        <time dateTime={message.at} title={DATE_TIME.format(at)}>{TIME.format(at)}</time>
                        <span className="xp-res-msg-kind">{kind.label}</span>
                        {message.source === "visual" && <span className="pill" title="A run of the visual's own query">Visual</span>}
                        <span className="xp-res-msg-text">{message.text}</span>
                    </div>
                );
            })}
        </div>
    );
}
