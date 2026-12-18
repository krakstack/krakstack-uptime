import { DateTime, Option } from "effect";

export const isTimeZone = (value: string): boolean =>
  Option.isSome(DateTime.zoneMakeNamed(value));

const dateFields = {
  year: "numeric",
  month: "short",
  day: "numeric",
} as const;

export const formatTimestamp = (
  timestamp: number,
  timeZone: string,
  locale = "en",
): string =>
  DateTime.format(DateTime.makeUnsafe(timestamp), {
    ...dateFields,
    locale,
    hour: "2-digit",
    minute: "2-digit",
    timeZone,
    timeZoneName: "short",
  });

export const formatUtcDate = (timestamp: number, locale: string): string =>
  DateTime.formatUtc(DateTime.makeUnsafe(timestamp), { ...dateFields, locale });
