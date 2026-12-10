import { useEffect, useRef, useState, type DragEvent } from "react";
import { carriesField, readFieldDrag, type DraggedField } from "@/model/field-drag";

/**
 * Makes a well a place to drop a field dragged from the Data pane or the model diagram.
 * `accepts` says which fields the well has a use for; any other is refused, so it shows no drop cursor.
 * Spread `handlers` on the well. `over` is true while a field it will take is held over it.
 */
export function useFieldDrop(enabled: boolean, accepts: (field: DraggedField) => boolean, onField: (field: DraggedField) => void) {
    const [over, setOver] = useState(false);
    // A drop target cannot read a drag's data until the drop, only that it carries a field. The field is
    // read as the drag starts instead. A drag from another window is not seen starting, and is judged when dropped.
    const dragged = useRef<DraggedField | null>(null);

    useEffect(() => {
        // On the document, so these run after the source has put its field on the drag.
        const onStart = (event: globalThis.DragEvent) => {
            dragged.current = event.dataTransfer ? readFieldDrag(event.dataTransfer) : null;
        };
        const onEnd = () => {
            dragged.current = null;
            setOver(false);
        };
        document.addEventListener("dragstart", onStart);
        document.addEventListener("dragend", onEnd);
        return () => {
            document.removeEventListener("dragstart", onStart);
            document.removeEventListener("dragend", onEnd);
        };
    }, []);

    const takes = (event: DragEvent) => enabled && carriesField(event.dataTransfer) && (!dragged.current || accepts(dragged.current));

    const handlers = {
        onDragOver: (event: DragEvent<HTMLElement>) => {
            if (!takes(event)) return;
            event.preventDefault();
            event.dataTransfer.dropEffect = "copy";
            setOver(true);
        },
        onDragLeave: (event: DragEvent<HTMLElement>) => {
            // Moving onto something inside the well is not leaving it.
            if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOver(false);
        },
        onDrop: (event: DragEvent<HTMLElement>) => {
            setOver(false);
            if (!takes(event)) return;
            const field = readFieldDrag(event.dataTransfer);
            if (!field || !accepts(field)) return;
            event.preventDefault();
            onField(field);
        },
    };
    return { over, handlers };
}
