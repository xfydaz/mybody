import {
  DndContext,
  PointerSensor,
  KeyboardSensor,
  useSensor,
  useSensors,
  closestCenter,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  useSortable,
  sortableKeyboardCoordinates,
  arrayMove,
  rectSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical, EyeOff, Expand, ArrowUpRight, Plus } from "lucide-react";
import { names, type Layout, type Kind } from "@/lib/model";
export const defaults: Layout = {
  order: ["task", "event", "bookmark", "project", "note", "diary", "image"],
  hide: [],
  wide: ["task", "note"],
};
function Tile({
  id,
  layout,
  edit,
  update,
  go,
  children,
  more,
}: {
  id: Kind;
  layout: Layout;
  edit: boolean;
  update: (l: Layout) => void;
  go: (id: Kind) => void;
  children: React.ReactNode;
  more: () => void;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id, disabled: !edit });
  return (
    <section
      ref={setNodeRef}
      style={{
        transform: CSS.Transform.toString(transform),
        transition,
        zIndex: isDragging ? 5 : undefined,
      }}
      className={
        "panel tile " + (layout.wide.includes(id) ? "wide " : "") + "tile-" + id
      }
    >
      <div className="tilehead">
        {edit && (
          <button
            title="拖动排序"
            className="touch-none cursor-grab"
            {...attributes}
            {...listeners}
          >
            <GripVertical />
          </button>
        )}
        <h2>
          {id === "task" ? "今日待办" : id === "note" ? "最近记录" : names[id]}
        </h2>
        <div className="grow" />
        {edit ? (
          <>
            <button
              title="切换卡片宽度"
              className="square"
              onClick={() =>
                update({
                  ...layout,
                  wide: layout.wide.includes(id)
                    ? layout.wide.filter((i) => i !== id)
                    : layout.wide.concat(id),
                })
              }
            >
              <Expand />
            </button>
            <button
              title="隐藏"
              className="square"
              onClick={() => update({ ...layout, hide: [...layout.hide, id] })}
            >
              <EyeOff />
            </button>
          </>
        ) : (
          <>
            <button
              title={"新建" + names[id]}
              className="square"
              onClick={more}
            >
              <Plus />
            </button>
            <button
              title={"打开" + names[id]}
              className="round"
              onClick={() => go(id)}
            >
              <ArrowUpRight />
            </button>
          </>
        )}
      </div>
      {children}
    </section>
  );
}
export function Widgets({
  layout,
  edit,
  update,
  go,
  render,
  more,
}: {
  layout: Layout;
  edit: boolean;
  update: (l: Layout) => void;
  go: (id: Kind) => void;
  render: (id: Kind) => React.ReactNode;
  more: (id: Kind) => void;
}) {
  const visible = layout.order.filter((id) => !layout.hide.includes(id));
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );
  function drag({ active, over }: DragEndEvent) {
    if (over && active.id !== over.id)
      update({
        ...layout,
        order: arrayMove(
          layout.order,
          layout.order.indexOf(active.id as Kind),
          layout.order.indexOf(over.id as Kind),
        ),
      });
  }
  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragEnd={drag}
    >
      <SortableContext items={visible} strategy={rectSortingStrategy}>
        <div className="tiles">
          {visible.map((id) => (
            <Tile
              key={id}
              id={id}
              layout={layout}
              edit={edit}
              go={go}
              more={() => more(id)}
              update={update}
            >
              {render(id)}
            </Tile>
          ))}
        </div>
      </SortableContext>
    </DndContext>
  );
}
