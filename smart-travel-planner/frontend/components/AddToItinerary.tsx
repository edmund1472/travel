"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ApiError,
  addFlightToItinerary,
  createItinerary,
  listItineraries,
  type Flight,
  type Itinerary,
} from "@/lib/api";
import { formatPrice } from "@/lib/format";
import { AlertIcon, CheckIcon, MapIcon, PlusIcon } from "./icons";

const errorMessage = (err: unknown, fallback: string) => (err instanceof ApiError ? err.message : fallback);

/** Lists the user's itineraries with an "Add" button each, plus a quick "create and add" form. */
export default function AddToItinerary({ flight }: { flight: Flight }) {
  const [itineraries, setItineraries] = useState<Itinerary[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<number | "new" | null>(null);
  const [newName, setNewName] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    listItineraries()
      .then(setItineraries)
      .catch((err) => setError(errorMessage(err, "Couldn't load your itineraries. Is the backend running?")))
      .finally(() => setLoading(false));
  }, []);

  const replace = (updated: Itinerary) =>
    setItineraries((list) => (list.some((i) => i.id === updated.id) ? list.map((i) => (i.id === updated.id ? updated : i)) : [updated, ...list]));

  const add = async (itinerary: Itinerary) => {
    setBusyId(itinerary.id);
    setError("");
    try {
      replace(await addFlightToItinerary(itinerary.id, flight));
    } catch (err) {
      setError(errorMessage(err, "Couldn't add the flight. Please try again."));
    } finally {
      setBusyId(null);
    }
  };

  const createAndAdd = async (event: React.FormEvent) => {
    event.preventDefault();
    const name = newName.trim();
    if (!name) return;
    setBusyId("new");
    setError("");
    try {
      const created = await createItinerary(name);
      replace(await addFlightToItinerary(created.id, flight));
      setNewName("");
    } catch (err) {
      setError(errorMessage(err, "Couldn't create the itinerary. Please try again."));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5">
      <div className="flex items-center justify-between">
        <h2 className="flex items-center gap-2 font-semibold text-slate-900">
          <MapIcon width={18} height={18} className="text-indigo-600" /> Add to itinerary
        </h2>
        <Link href="/itineraries" className="text-sm font-medium text-indigo-600 hover:text-indigo-500">
          View all
        </Link>
      </div>
      <p className="mt-1 text-sm text-slate-500">Build out a trip, or make a few versions to compare.</p>

      {error && (
        <p className="mt-3 flex items-start gap-2 rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-700">
          <AlertIcon width={16} height={16} className="mt-0.5 shrink-0" /> {error}
        </p>
      )}

      <ul className="mt-4 space-y-2">
        {loading
          ? [0, 1].map((i) => <li key={i} className="h-14 animate-pulse rounded-xl bg-slate-100" />)
          : itineraries.map((itinerary) => {
              const added = itinerary.flights.some((f) => f.flight.id === flight.id);
              const total = itinerary.flights.reduce((sum, f) => sum + f.flight.price, 0);
              return (
                <li key={itinerary.id} className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 px-3 py-2.5">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-900">{itinerary.name}</p>
                    <p className="text-xs text-slate-500">
                      {itinerary.flights.length} flight{itinerary.flights.length === 1 ? "" : "s"}
                      {total > 0 && ` · ${formatPrice(total)}`}
                    </p>
                  </div>
                  {added ? (
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700">
                      <CheckIcon width={14} height={14} /> Added
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => add(itinerary)}
                      disabled={busyId !== null}
                      className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-indigo-600 disabled:opacity-50"
                    >
                      <PlusIcon width={14} height={14} /> {busyId === itinerary.id ? "Adding…" : "Add"}
                    </button>
                  )}
                </li>
              );
            })}
      </ul>

      <form onSubmit={createAndAdd} className="mt-3 flex gap-2">
        <input
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          maxLength={80}
          placeholder={itineraries.length ? "New itinerary name" : "Name your first itinerary, e.g. Summer in Tokyo"}
          className="min-w-0 flex-1 rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-100"
        />
        <button
          type="submit"
          disabled={!newName.trim() || busyId !== null}
          className="shrink-0 rounded-xl bg-indigo-600 px-3 py-2 text-sm font-semibold text-white transition hover:bg-indigo-500 disabled:opacity-50"
        >
          {busyId === "new" ? "Creating…" : "Create & add"}
        </button>
      </form>
    </section>
  );
}
