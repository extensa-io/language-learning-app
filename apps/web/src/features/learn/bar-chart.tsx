import { cn } from "@/lib/utils";
import { axisTicks } from "./chart-ticks";

export type Bar = {
  readonly key: string;
  /** Short axis label, for example `Mon`. */
  readonly label: string;
  /** Full description for screen readers and the data table, for example `Mon, Dec 15`. */
  readonly description: string;
  readonly value: number;
  readonly highlight?: boolean;
};

const width = 320;
const height = 190;
const top = 30;
const bottom = 28;
const left = 28;
const plotHeight = height - top - bottom;

/**
 * A small accessible bar chart. The drawing is a decorative image; the same numbers
 * are available as a summary sentence and a table for assistive technology, and each
 * bar is focusable. The highlighted bar is marked by an outline and a bold label as
 * well as by color. It has no entry animation, so reduced motion needs no handling.
 */
export function BarChart({
  title,
  summary,
  valueLabel,
  bars,
}: {
  title: string;
  summary: string;
  /** Column heading and unit, for example `Reviews`. */
  valueLabel: string;
  bars: readonly Bar[];
}) {
  const max = Math.max(0, ...bars.map((bar) => bar.value));
  const ticks = axisTicks(max);
  const scaleMax = Math.max(...ticks);
  const slot = (width - left) / Math.max(1, bars.length);
  const barWidth = slot * 0.6;
  const y = (value: number) =>
    top + plotHeight - (value / scaleMax) * plotHeight;

  return (
    <figure className="space-y-2">
      <figcaption className="font-medium">{title}</figcaption>
      <p>{summary}</p>
      <svg
        viewBox={`0 0 ${String(width)} ${String(height)}`}
        className="h-auto w-full max-w-xl"
        aria-hidden="false"
        role="group"
        aria-label={title}
      >
        {ticks.map((tick) => (
          <g key={tick}>
            <line
              x1={left}
              x2={width}
              y1={y(tick)}
              y2={y(tick)}
              className="stroke-border"
              strokeWidth={1}
            />
            <text
              x={left - 6}
              y={y(tick)}
              textAnchor="end"
              dominantBaseline="middle"
              className="fill-muted-foreground text-[10px]"
            >
              {tick}
            </text>
          </g>
        ))}
        {bars.map((bar, position) => {
          const x = left + position * slot + (slot - barWidth) / 2;
          const barHeight = (bar.value / scaleMax) * plotHeight;
          return (
            <g
              key={bar.key}
              tabIndex={0}
              role="img"
              aria-label={`${bar.description}: ${String(bar.value)} ${valueLabel.toLowerCase()}`}
              className="group outline-none"
            >
              <rect
                x={x}
                y={bar.value === 0 ? y(0) - 2 : y(bar.value)}
                width={barWidth}
                height={bar.value === 0 ? 2 : barHeight}
                rx={2}
                className={cn(
                  bar.value === 0 ? "fill-muted-foreground/40" : "fill-primary",
                  bar.highlight === true && "stroke-foreground",
                  "group-focus-visible:stroke-ring group-focus-visible:[stroke-width:3px]",
                )}
                strokeWidth={bar.highlight === true ? 2 : 0}
              />
              {bar.value > 0 && (
                <text
                  x={x + barWidth / 2}
                  y={y(bar.value) - 4}
                  textAnchor="middle"
                  className="fill-foreground text-[10px]"
                >
                  {bar.value}
                </text>
              )}
              <text
                x={x + barWidth / 2}
                y={height - 10}
                textAnchor="middle"
                className={cn(
                  "fill-muted-foreground text-[10px]",
                  bar.highlight === true && "fill-foreground font-bold",
                )}
              >
                {bar.highlight === true ? "Today" : bar.label}
              </text>
              <text
                x={left}
                y={11}
                className="pointer-events-none fill-foreground text-[11px] font-medium opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100"
              >
                {`${bar.description}: ${String(bar.value)} ${valueLabel.toLowerCase()}`}
              </text>
              <title>{`${bar.description}: ${String(bar.value)}`}</title>
            </g>
          );
        })}
      </svg>
      <table className="sr-only">
        <caption>{title}</caption>
        <thead>
          <tr>
            <th scope="col">Day</th>
            <th scope="col">{valueLabel}</th>
          </tr>
        </thead>
        <tbody>
          {bars.map((bar) => (
            <tr key={bar.key}>
              <th scope="row">{bar.description}</th>
              <td>{bar.value}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}
