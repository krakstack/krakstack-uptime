import { Schema } from "effect";
import { UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { Tooltip } from "effect/ui/kit";
import {
  TooltipArrow,
  TooltipPopup,
  TooltipPositioner,
} from "./effectcn/tooltip.ts";

export const UptimeBar = Schema.Struct({
  bucket: Schema.Int,
  tone: Schema.Literals(["empty", "good", "warn", "bad"]),
  label: Schema.String,
}).annotate({ identifier: "UptimeBar" });

const barBackground = {
  empty: "bg-muted",
  good: "bg-operational",
  warn: "bg-warning",
  bad: "bg-outage",
};

const Message = UiSchema.TaggedEnum({
  EnteredBar: { bucket: Schema.Int },
  DismissedTooltip: {},
}).annotate({ identifier: "UptimeChartMessage" });

export const UptimeChart = Html.component({
  name: "UptimeChart",
  props: Schema.Struct({
    label: Schema.String,
    bars: Schema.Array(UptimeBar),
  }).annotate({ identifier: "UptimeChartProps" }),
  model: Schema.Struct({
    bucket: Schema.NullOr(Schema.Int),
    open: Schema.Boolean,
  }),
  message: Message,
}).make({
  init: () => ({ bucket: null, open: false }),
  update: {
    EnteredBar: ($, { bucket }) => $.evolve({ bucket, open: true }),
    // Keep the last bar's content in place while the popup fades out.
    DismissedTooltip: ($) => $.evolve({ open: false }),
  },
  view: (h, model) => {
    const bar = h.props.bars.find((bar) => bar.bucket === model.bucket);
    const open = model.open && bar !== undefined;
    return h.div(
      h.div
        .class(
          "mt-5 grid h-8 grid-cols-[repeat(90,minmax(0,1fr))]",
          "max-[700px]:h-6 max-[700px]:grid-cols-[repeat(60,minmax(0,1fr))] max-[700px]:[&>i:nth-child(-n+30)]:hidden",
        )
        .attrs({ role: "group", "aria-label": h.props.label })
        .on("pointerleave", Message.DismissedTooltip())
        .children(
          h.props.bars.map((bar) =>
            h.i
              .key(String(bar.bucket))
              .id(h.id("bar", bar.bucket))
              .class(
                "block rounded-xs border-e-2 border-transparent bg-clip-padding max-[700px]:border-e",
                barBackground[bar.tone],
              )
              .attrs({ role: "img", "aria-label": bar.label })
              .on("pointerenter", ({ pointerType }) =>
                pointerType === "touch"
                  ? undefined
                  : Message.EnteredBar({ bucket: bar.bucket }),
              ),
          ),
        ),
      Tooltip(h, {
        props: {
          open,
          anchor: bar ? h.id("bar", bar.bucket) : undefined,
          sideOffset: 8,
          disableHoverablePopup: true,
        },
        onEmit: (event) =>
          event._tag === "RequestedClose"
            ? Message.DismissedTooltip()
            : undefined,
        view: (tooltip) =>
          TooltipPositioner(h, tooltip).children(
            TooltipPopup(h, tooltip, {
              class:
                "max-w-[min(22rem,calc(100vw-1rem))] bg-white whitespace-normal text-neutral-900",
            })
              .attr("role", "tooltip")
              .attr("aria-hidden", open ? undefined : "true")
              .children(
                TooltipArrow(h, tooltip, { class: "bg-white" }),
                bar &&
                  h.span
                    .class(
                      "size-2 shrink-0 rounded-full",
                      barBackground[bar.tone],
                    )
                    .attr("aria-hidden", "true"),
                bar?.label,
              ),
          ),
      }),
    );
  },
});
