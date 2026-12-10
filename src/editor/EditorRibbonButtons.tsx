import { useApp, type EditorCommand } from "@/app/store";
import { Icon, type IconName } from "@/layout/Icon";
import { FORMAT_AVAILABLE, FORMAT_UNAVAILABLE_REASON } from "./format-dax";

const BUTTONS: { id: EditorCommand; label: string; icon: IconName; title: string }[] = [
    { id: "format", label: "Format", icon: "format", title: "Format the query with DAX Formatter (Shift+Alt+F)" },
    { id: "comment", label: "Comment", icon: "comment", title: "Comment the selected lines (Ctrl+/ toggles)" },
    { id: "uncomment", label: "Uncomment", icon: "uncomment", title: "Uncomment the selected lines (Ctrl+/ toggles)" },
    { id: "find", label: "Find", icon: "search", title: "Find (Ctrl+F)" },
    { id: "replace", label: "Replace", icon: "replace", title: "Replace (Ctrl+H)" },
    { id: "palette", label: "Command palette", icon: "palette", title: "All editor commands (F1)" },
];

/** The ribbon's editing buttons. Each is available once the editor has registered the command behind it. */
export function EditorRibbonButtons() {
    const commands = useApp((s) => s.editorCommands);
    return (
        <>
            {BUTTONS.map((button) => {
                const unavailable = button.id === "format" && !FORMAT_AVAILABLE;
                return (
                    <button
                        key={button.id}
                        type="button"
                        className="tb"
                        data-testid={`editor-${button.id}`}
                        title={unavailable ? FORMAT_UNAVAILABLE_REASON : button.title}
                        disabled={unavailable || !commands[button.id]}
                        onClick={() => commands[button.id]?.()}
                    >
                        <Icon name={button.icon} />
                        {button.label}
                    </button>
                );
            })}
        </>
    );
}
