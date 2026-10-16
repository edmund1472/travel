"use client";

import FlightSearchForm, { type SearchValues } from "./FlightSearchForm";

/** Slim, single-row search bar used on the results page, pre-filled with the current search. */
export default function CompactFlightSearch({ initial, itineraryId }: { initial?: Partial<SearchValues>; itineraryId?: number }) {
  return <FlightSearchForm variant="compact" initial={initial} itineraryId={itineraryId} />;
}
