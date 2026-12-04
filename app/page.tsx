import Honeycomb from "@/components/Honeycomb";
import { timeline } from "@/lib/timeline";

// The row of photos at the top of the page, oldest to newest, ending with the engagement
const cover = ["junior-prom", "happy-spain", "york-trip", "california-stroll", "athens", "the-proposal"];

export default function OurStory() {
  return (
    <section className="px-4 md:px-8">
      <Honeycomb moments={timeline} cover={cover} />
    </section>
  );
}
