"use client";
/* eslint-disable @next/next/no-img-element -- airline logos come from arbitrary SerpAPI hosts */

import { Suspense, useMemo, useSyncExternalStore } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import AddToItinerary from "@/components/AddToItinerary";
import SiteHeader from "@/components/SiteHeader";
import {
  AlertIcon,
  ArrowRightIcon,
  ChevronLeftIcon,
  ClockIcon,
  ExternalLinkIcon,
  LeafIcon,
  PlaneIcon,
} from "@/components/icons";
import type { Flight, FlightSegment, Layover } from "@/lib/api";
import { cityFor } from "@/lib/airports";
import { flightFromSnapshot, storedFlightsSnapshot } from "@/lib/flightStore";
import { dayOffset, formatPrice, formatShortDate, formatTime, stopsLabel } from "@/lib/format";

export default function FlightDetailsPage() {
  return (
    <main className="min-h-screen bg-slate-50">
      <div className="border-b border-slate-200 bg-white">
        <SiteHeader />
      </div>
      <Suspense fallback={<DetailsSkeleton />}>
        <FlightDetails />
      </Suspense>
    </main>
  );
}

// localStorage only exists in the browser; on the server render nothing and fill in after hydration.
const subscribe = (onChange: () => void) => {
  window.addEventListener("storage", onChange);
  return () => window.removeEventListener("storage", onChange);
};

function FlightDetails() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const id = searchParams.get("id") ?? "";
  const itineraryId = Number(searchParams.get("itinerary")) || undefined;
  const snapshot = useSyncExternalStore(subscribe, storedFlightsSnapshot, () => undefined);
  const flight = useMemo(() => (snapshot === undefined ? undefined : flightFromSnapshot(snapshot, id)), [snapshot, id]);

  if (flight === undefined) return <DetailsSkeleton />;

  if (!flight) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 sm:px-6">
        <div className="flex flex-col items-center rounded-3xl border border-slate-200 bg-white px-6 py-16 text-center">
          <span className="grid h-14 w-14 place-items-center rounded-2xl bg-amber-50 text-amber-500">
            <AlertIcon width={28} height={28} />
          </span>
          <h1 className="mt-4 text-lg font-semibold text-slate-900">We can&apos;t find that flight anymore</h1>
          <p className="mt-1 max-w-md text-sm text-slate-500">
            Flight details are kept on this device after you open them from a search. Run the search again to see it.
          </p>
          <Link href="/" className="mt-6 rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-slate-800">
            Search flights
          </Link>
        </div>
      </div>
    );
  }

  const date = flight.departureTime.split(" ")[0];
  const plusDays = dayOffset(flight.departureTime, flight.arrivalTime);

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 lg:px-8">
      <button
        type="button"
        // Opened in a fresh tab there's nothing to go back to, so fall back to the search page.
        onClick={() => (window.history.length > 1 ? router.back() : router.push("/"))}
        className="mb-4 inline-flex items-center gap-1 text-sm font-medium text-slate-500 hover:text-slate-900"
      >
        <ChevronLeftIcon width={16} height={16} /> Back to results
      </button>

      {/* Summary */}
      <header className="flex flex-col gap-5 rounded-3xl border border-slate-200 bg-white p-6 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-4">
          <AirlineLogo src={flight.airlineLogo} size="lg" />
          <div>
            <h1 className="flex flex-wrap items-center gap-x-3 text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">
              {cityFor(flight.departure) || flight.departure}
              <ArrowRightIcon className="text-slate-400" />
              {cityFor(flight.arrival) || flight.arrival}
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              {formatShortDate(date)} · {formatTime(flight.departureTime)} – {formatTime(flight.arrivalTime)}
              {plusDays > 0 && <span className="font-semibold text-rose-500"> (+{plusDays})</span>} · {flight.duration} ·{" "}
              <span className={flight.stops === 0 ? "text-emerald-600" : "text-amber-600"}>{stopsLabel(flight.stops)}</span>
            </p>
            <p className="mt-0.5 text-sm text-slate-400">
              {flight.airline} · {flight.flightNumbers}
            </p>
          </div>
        </div>
        <div className="sm:text-right">
          <p className="text-3xl font-bold tracking-tight text-slate-900">{formatPrice(flight.price)}</p>
          <p className="text-xs text-slate-500">one way, per traveler</p>
        </div>
      </header>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_22rem]">
        {/* Journey */}
        <section className="rounded-3xl border border-slate-200 bg-white p-6">
          <h2 className="font-semibold text-slate-900">Journey</h2>
          <ol className="mt-5">
            {flight.segments.map((segment, i) => (
              <li key={`${segment.flightNumber}-${i}`}>
                <SegmentCard segment={segment} />
                {flight.layovers[i] && <LayoverRow layover={flight.layovers[i]} />}
              </li>
            ))}
          </ol>
          {flight.segments.length === 0 && <p className="text-sm text-slate-500">No segment details for this flight.</p>}
        </section>

        {/* Sidebar */}
        <aside className="space-y-4 lg:sticky lg:top-6 lg:self-start">
          <section className="rounded-2xl border border-slate-200 bg-white p-5">
            <h2 className="font-semibold text-slate-900">Book this flight</h2>
            <p className="mt-1 text-sm text-slate-500">
              Opens Google Flights for this route and date. Pick the {flight.airline} {formatTime(flight.departureTime)} departure to see
              booking options.
            </p>
            <a
              href={flight.bookingUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-4 flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-lg shadow-indigo-600/25 transition hover:bg-indigo-500"
            >
              Book on Google Flights <ExternalLinkIcon width={16} height={16} />
            </a>
          </section>

          <AddToItinerary flight={flight} targetId={itineraryId} />

          <Emissions flight={flight} />
        </aside>
      </div>
    </div>
  );
}

function SegmentCard({ segment }: { segment: FlightSegment }) {
  const details = [segment.travelClass, segment.airplane, segment.legroom && `${segment.legroom} legroom`].filter(Boolean);
  return (
    <div className="grid grid-cols-[1.25rem_1fr] gap-x-4">
      {/* Rail */}
      <div className="flex flex-col items-center pt-1.5">
        <span className="h-3 w-3 rounded-full border-2 border-indigo-500 bg-white" />
        <span className="w-px flex-1 bg-slate-200" />
        <span className="h-3 w-3 rounded-full bg-indigo-500" />
      </div>

      <div className="space-y-4 pb-2">
        <Stop time={segment.departureTime} code={segment.departureAirport} name={segment.departureAirportName} />

        <div className="rounded-2xl bg-slate-50 p-4">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <AirlineLogo src={segment.airlineLogo} />
            <p className="text-sm font-semibold text-slate-900">
              {segment.airline} <span className="font-normal text-slate-500">· {segment.flightNumber}</span>
            </p>
            <span className="inline-flex items-center gap-1 text-sm text-slate-500">
              <ClockIcon width={14} height={14} /> {segment.duration}
            </span>
          </div>
          {details.length > 0 && <p className="mt-2 text-sm text-slate-600">{details.join(" · ")}</p>}
          {(segment.overnight || segment.oftenDelayed) && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {segment.overnight && <Tag tone="indigo">Overnight flight</Tag>}
              {segment.oftenDelayed && <Tag tone="amber">Often delayed 30+ min</Tag>}
            </div>
          )}
          {segment.amenities.length > 0 && (
            <ul className="mt-3 flex flex-wrap gap-1.5">
              {segment.amenities.map((a) => (
                <li key={a}>
                  <Tag>{a}</Tag>
                </li>
              ))}
            </ul>
          )}
        </div>

        <Stop time={segment.arrivalTime} code={segment.arrivalAirport} name={segment.arrivalAirportName} />
      </div>
    </div>
  );
}

function Stop({ time, code, name }: { time: string; code: string; name: string }) {
  return (
    <div className="flex flex-wrap items-baseline gap-x-3">
      <p className="text-lg font-semibold tabular-nums text-slate-900">{formatTime(time)}</p>
      <p className="text-sm text-slate-700">
        <span className="font-semibold">{code}</span> · {name || cityFor(code)}
      </p>
      <p className="text-xs text-slate-400">{formatShortDate(time.split(" ")[0])}</p>
    </div>
  );
}

function LayoverRow({ layover }: { layover: Layover }) {
  return (
    <div className="my-4 ml-9 flex flex-wrap items-center gap-2 rounded-xl border border-dashed border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
      <ClockIcon width={16} height={16} />
      <span className="font-semibold">{layover.duration} layover</span>
      <span>
        in {cityFor(layover.airport) || layover.airportName} ({layover.airport})
      </span>
      {layover.overnight && <Tag tone="amber">Overnight</Tag>}
    </div>
  );
}

function Emissions({ flight }: { flight: Flight }) {
  if (flight.emissionsKg == null) return null;
  const typical = flight.typicalEmissionsKg;
  const diff = typical ? Math.round(((flight.emissionsKg - typical) / typical) * 100) : null;
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5">
      <h2 className="flex items-center gap-2 font-semibold text-slate-900">
        <LeafIcon width={18} height={18} className="text-emerald-600" /> Emissions
      </h2>
      <p className="mt-2 text-2xl font-semibold text-slate-900">
        {flight.emissionsKg} kg <span className="text-sm font-normal text-slate-500">CO₂e</span>
      </p>
      {diff !== null && (
        <p className={`text-sm ${diff <= 0 ? "text-emerald-600" : "text-amber-600"}`}>
          {diff === 0 ? "Typical for this route" : `${Math.abs(diff)}% ${diff < 0 ? "lower" : "higher"} than typical (${typical} kg)`}
        </p>
      )}
    </section>
  );
}

function AirlineLogo({ src, size = "sm" }: { src: string; size?: "sm" | "lg" }) {
  const box = size === "lg" ? "h-14 w-14 rounded-2xl" : "h-8 w-8 rounded-lg";
  return (
    <span className={`grid shrink-0 place-items-center overflow-hidden border border-slate-100 bg-white ${box}`}>
      {src ? <img src={src} alt="" className="h-3/4 w-3/4 object-contain" /> : <PlaneIcon className="text-slate-400" />}
    </span>
  );
}

function Tag({ children, tone = "slate" }: { children: React.ReactNode; tone?: "slate" | "amber" | "indigo" }) {
  const tones = {
    slate: "bg-white text-slate-600 ring-1 ring-slate-200",
    amber: "bg-amber-100 text-amber-800",
    indigo: "bg-indigo-50 text-indigo-700",
  };
  return <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-medium ${tones[tone]}`}>{children}</span>;
}

function DetailsSkeleton() {
  return (
    <div className="mx-auto max-w-6xl animate-pulse space-y-6 px-4 py-10 sm:px-6 lg:px-8">
      <div className="h-32 rounded-3xl bg-white" />
      <div className="grid gap-6 lg:grid-cols-[1fr_22rem]">
        <div className="h-96 rounded-3xl bg-white" />
        <div className="h-64 rounded-2xl bg-white" />
      </div>
    </div>
  );
}
