import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { isPreviewDeployment, siteConfig } from "@/lib/site-config";
import artistsData, { type DatasetRecord } from "@/lib/datasets/artists";
import type { PageContent, Route } from "@/lib/content";
import { PageRenderer } from "@/components/PageRenderer";

// One static page per artist in the pool dataset (the records whose field key
// is "songs-in-pool"; genres and difficulties carry their own keys and stay on
// /artists/ and /play/...). The dataset is already ordered deepest pool first,
// so record order is the ranking quoted in the copy below.
const artistRecords = artistsData.records.filter((record) => Boolean(record.fields["songs-in-pool"]));

const OBSERVED_AT = artistsData.observedAt.slice(0, 10);

const ORDINALS = ["1st", "2nd", "3rd", "4th", "5th", "6th", "7th", "8th", "9th", "10th", "11th", "12th", "13th", "14th", "15th", "16th"];

/** Same slug rule the entity marks and the /artists/ table record keys use. */
function artistSlug(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}

function recordForSlug(slug: string): DatasetRecord | undefined {
  return artistRecords.find((record) => artistSlug(record.name) === slug);
}

function pageDescription(record: DatasetRecord): string {
  const count = String(record.fields["songs-in-pool"]);
  return `${count} ${record.name} tracks are in the built-in song pool. Hear 0.1 seconds of a ${record.name} song, name it, and score up to 50,000 for a five-song run — free in your browser, no sign-up.`;
}

type Params = { artist: string };

export const dynamicParams = false;

export async function generateStaticParams(): Promise<Params[]> {
  return artistRecords.map((record) => ({ artist: artistSlug(record.name) }));
}

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const { artist } = await params;
  const record = recordForSlug(artist);
  if (!record) return {};
  return {
    // The page's own SERP title. The <link rel="canonical"> comes from
    // PageRenderer via the synthetic route below, like every other page, so
    // the document never carries two canonical tags.
    title: `Guess the Song by ${record.name}`,
    description: pageDescription(record),
    robots: isPreviewDeployment() ? { index: false, follow: false } : { index: true, follow: true },
  };
}

// Copy rebuilt from the approved pool facts (content/artists.json and the
// dataset) — internal links only, no outbound citations.
function artistContent(record: DatasetRecord): PageContent {
  const name = record.name;
  const count = String(record.fields["songs-in-pool"]);
  const rank = artistRecords.indexOf(record) + 1;
  const rankWord = ORDINALS[rank - 1] ?? `${rank}th`;
  return {
    title: `Guess the Song by ${name}`,
    description: pageDescription(record),
    h1: `Guess the Song by ${name}`,
    heroText: `${count} ${name} tracks sit in the built-in song pool. This page collects what that artist cut means for your rounds — how deep the pool runs, how it scores, and where to start playing.`,
    ctas: [],
    sections: [
      {
        id: "pool",
        title: `The ${name} pool`,
        body: `${count} charting ${name} tracks are in the pool every round draws from (pool census observed ${OBSERVED_AT}). That is the ${rankWord} largest artist cut of the ${artistRecords.length} listed in the [artist directory](/artists/), and the counts move as charting songs change, so an artist's pool can grow between visits.`,
      },
      {
        id: "rounds",
        title: `How a ${name} round plays`,
        body: "Scoring is the same in every pool; the artist cut changes what you know, not how the round is scored.",
        items: [
          {
            title: "Recognition speed decides the round",
            body: `If you can name ${count} ${name} songs, an artist round is a race against the clock on your own knowledge, not a lucky guess.`,
          },
          {
            title: "Scoring never changes",
            body: "Each song starts at 10,000 points and drops as the clip unlocks, with 500 off for every wrong guess.",
          },
          {
            title: "A deeper pool is not worth more",
            body: "A harder pool does not raise the ceiling of 50,000 for a 5-song run — it just makes the same ceiling harder to reach.",
          },
        ],
      },
      {
        id: "start",
        title: "Where to start",
        body: `Start with the standard mixed pool in the [main game](/) once, then narrow — the [artist directory](/artists/) lists every cut with its size, and the [how-to-play guide](/how-to-play/) walks through scoring and the 0.1-second reveal step by step. The [daily challenge](/daily/) draws one deterministic track from the same pool every calendar day.`,
      },
    ],
  };
}

export default async function ArtistPage({ params }: { params: Promise<Params> }) {
  const { artist } = await params;
  const record = recordForSlug(artist);
  if (!record) notFound();
  const slug = artistSlug(record.name);
  const path = `/artists/${slug}/`;
  // A synthetic route contract: PageRenderer owns <head> and renders the
  // registered interior from components/native/registry.tsx exactly like the
  // catch-all pages, so canonical, robots, OG tags and JSON-LD follow the same
  // chain as the rest of the site and point at this page itself.
  const route: Route = {
    path,
    contentKey: "artists",
    title: `Guess the Song by ${record.name}`,
    description: pageDescription(record),
    index: true,
    canonical: path,
    navLabel: record.name,
  };
  return <PageRenderer route={route} content={artistContent(record)} config={siteConfig} />;
}
