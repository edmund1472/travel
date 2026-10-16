"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { resultsUrl, saveSearch, type Itinerary, type NewSearch } from "@/lib/api";
import { cityFor } from "@/lib/airports";
import AirportInput from "./AirportInput";
import DatePicker from "./DatePicker";
import { MAX_ORIGINS } from "./FlightSearchForm";
import { AlertIcon, LandingIcon, SearchIcon, TakeoffIcon } from "./icons";

interface NextLegFormProps {
  itinerary: Itinerary;
  /** Where the trip currently ends; the next leg starts here. */
  from: string[];
  /** Earliest sensible departure: the day the previous leg lands. */
  date: string;
  onCancel?: () => void;
}

/** A small search that starts where the trip left off and adds the picked flight to `itinerary`. */
export default function NextLegForm({ itinerary, from, date, onCancel }: NextLegFormProps) {
  const router = useRouter();
  const [origins, setOrigins] = useState(from);
  const [destinations, setDestinations] = useState<string[]>([]);
  const [departDate, setDepartDate] = useState(date);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // The trip's starting point, offered as a one-click "fly home" destination.
  const home = itinerary.flights[0]?.flight.departure;
  const canGoHome = home && !origins.includes(home) && !destinations.includes(home);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (origins.length === 0) return setError("Choose where this leg starts.");
    if (destinations.length === 0) return setError("Choose where you're going next.");
    if (!departDate) return setError("Pick a date for this leg.");
    setError("");
    setSubmitting(true);

    const search: NewSearch = {
      homeAirport: origins.join(","),
      destinations: destinations.join(","),
      departDate,
      returnDate: null,
      tripDuration: "",
      customDays: null,
      allowLayovers: true,
    };
    // History is best effort, same as the main search form.
    await saveSearch(search).catch(console.error);
    router.push(resultsUrl(search, itinerary.id));
  };

  return (
    // Container query: three columns only when the form itself is wide (it also sits in a narrow sidebar).
    <form onSubmit={submit} className="@container space-y-2">
      <div className="grid gap-2 @xl:grid-cols-[1fr_1fr_0.9fr]">
        <AirportInput
          label="From"
          icon={<TakeoffIcon width={18} height={18} />}
          placeholder="City or airport"
          value={origins}
          onChange={setOrigins}
          exclude={destinations}
          multiple
          max={MAX_ORIGINS}
          compact
        />
        <AirportInput
          label="Next stop"
          icon={<LandingIcon width={18} height={18} />}
          placeholder="Where to next?"
          value={destinations}
          onChange={setDestinations}
          exclude={origins}
          multiple
          compact
        />
        <DatePicker label="Depart" value={departDate} onChange={setDepartDate} min={date || undefined} compact />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          {canGoHome && (
            <button
              type="button"
              onClick={() => setDestinations([home])}
              className="rounded-full bg-slate-100 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-200"
            >
              Fly home to {cityFor(home)} ({home})
            </button>
          )}
        </div>
        <div className="flex gap-2">
          {onCancel && (
            <button type="button" onClick={onCancel} className="rounded-xl px-3 py-2 text-sm font-medium text-slate-500 hover:text-slate-900">
              Cancel
            </button>
          )}
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-indigo-500 disabled:opacity-60"
          >
            <SearchIcon width={16} height={16} /> {submitting ? "Searching…" : "Find flights"}
          </button>
        </div>
      </div>

      {error && (
        <p className="flex items-center gap-2 rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-700">
          <AlertIcon width={16} height={16} /> {error}
        </p>
      )}
    </form>
  );
}
