import { useEffect, useState } from "react";
import { ArrowUpRight, Disc3, ListMusic } from "lucide-react";
import { useUserPlaylistCoverUrl } from "../hooks/useUserPlaylistCoverUrl";
import { shuffle } from "../utils/shuffle";

const ROTATION_MS = 60_000;
const FALLBACK_ART = ["jab-we-met.webp", "tamasha.webp", "aashiqui-2.webp"].map(
  (filename) => ({ cover: `/album-art/${filename}` }),
);

function shuffleOrder(count, previous) {
  const order = shuffle(Array.from({ length: count }, (_, index) => index));
  if (count > 1 && order[0] === previous) {
    const swap = 1 + Math.floor(Math.random() * (count - 1));
    [order[0], order[swap]] = [order[swap], order[0]];
  }
  return order;
}

function getArt(order, position) {
  return [
    order.length > 2 ? order[(position - 1 + order.length) % order.length] : null,
    order[position],
    order.length > 1 ? order[(position + 1) % order.length] : null,
  ];
}

function HeroCover({ item }) {
  const userCover = useUserPlaylistCoverUrl(item?.userPlaylistId);
  const cover = userCover || item?.cover;
  const Icon = item?.type === "playlist" ? ListMusic : Disc3;

  return (
    <div className="home__hero-cover">
      <Icon size={48} />
      {cover && (
        <img
          key={cover}
          src={cover}
          alt=""
          onError={({ currentTarget }) => {
            currentTarget.hidden = true;
          }}
        />
      )}
    </div>
  );
}

export default function DiscoveryHero({ items, onExplore }) {
  const [rotation, setRotation] = useState(() => ({
    order: shuffleOrder(items.length),
    position: 0,
    previousArt: null,
    step: 0,
  }));
  const { order, position, previousArt, step } = rotation;
  const activeIndex = order[position];
  const featured = items[activeIndex];
  const currentArt = featured
    ? getArt(order, position).map((index) => items[index])
    : FALLBACK_ART;

  useEffect(() => {
    if (items.length < 2) return;
    const timer = window.setTimeout(() => {
      const atEnd = position === order.length - 1;
      setRotation({
        order: atEnd ? shuffleOrder(items.length, activeIndex) : order,
        position: atEnd ? 0 : position + 1,
        previousArt: getArt(order, position),
        step: step + 1,
      });
    }, ROTATION_MS);
    return () => window.clearTimeout(timer);
  }, [activeIndex, items.length, order, position, step]);

  return (
    <header className="home__hero">
      <div className="home__hero-copy">
        <h1 id="discovery-title">Discover music</h1>
        <p>Explore albums, artists, and playlists.</p>
        {featured && (
          <button className="home__hero-action" type="button" onClick={() => onExplore(featured)}>
            <span>Explore {featured.name}</span>
            <ArrowUpRight size={17} aria-hidden="true" />
          </button>
        )}
      </div>
      <div className="home__hero-art" aria-hidden="true">
        {previousArt && (
          <div className="home__hero-art-layer home__hero-art-layer--outgoing" key={step - 1}>
            {previousArt.map((index, slot) => <HeroCover key={slot} item={items[index]} />)}
          </div>
        )}
        <div
          className={`home__hero-art-layer${previousArt ? " home__hero-art-layer--incoming" : ""}`}
          key={step}
        >
          {currentArt.map((item, slot) => <HeroCover key={slot} item={item} />)}
        </div>
      </div>
    </header>
  );
}
