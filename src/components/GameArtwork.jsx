import { Check, Heart, Plus } from 'lucide-react';

// Official downloaded game artwork stored locally under public/images/
const GAME_MEDIA = {
  gta: { src: '/images/game-gta6.jpg', fit: 'object-cover object-[50%_20%]', bg: '#1A1035' },
  combat: { src: '/images/game-mk1.jpg', fit: 'object-cover object-center', bg: '#EFEFEF' },
  fifa: { src: '/images/game-fc25.jpg', fit: 'object-cover object-[50%_20%]', bg: '#0A1A0F' },
  spiderman: { src: '/images/game-spiderman2.jpg', fit: 'object-contain object-center', bg: '#8B0000' },
  godofwar: { src: '/images/game-gow.jpg', fit: 'object-cover object-center', bg: '#0F1F33' },
  tekken: { src: '/images/game-tekken8.jpg', fit: 'object-cover object-center', bg: '#140808' },
  rdr2: { src: '/images/game-rdr2.jpg', fit: 'object-cover object-center', bg: '#8E0000' },
  gt7: { src: '/images/game-gt7.jpg', fit: 'object-contain object-center', bg: '#050914' },
  cod: { src: '/images/game-cod.jpg', fit: 'object-cover object-center', bg: '#0C0E0F' },
  ittakestwo: { src: '/images/game-ittakestwo.jpg', fit: 'object-cover object-center', bg: '#1E293B' },
  hogwarts: { src: '/images/game-hogwarts.jpg', fit: 'object-cover object-center', bg: '#162028' },
  ghost: { src: '/images/game-ghost.jpg', fit: 'object-cover object-center', bg: '#F4F1E8' },
  default: { src: '/images/ps5-hero.jpg', fit: 'object-cover object-center', bg: '#F3F4F6' },
};

export function GameCard({ game, selected, onToggle }) {
  const media = GAME_MEDIA[game.artworkKey] || GAME_MEDIA.default;
  const isAvailable = game.available !== false;

  return (
    <article
      className={`hover-card group flex min-w-[260px] flex-col overflow-hidden rounded-[20px] border bg-white p-3 sm:min-w-0 ${
        !isAvailable
          ? 'border-[#E5E7EB] opacity-55'
          : selected
          ? 'border-[#0B5CFF] ring-2 ring-[#0B5CFF]/15'
          : 'border-[#E5E7EB] hover:border-[#0B5CFF]'
      }`}
    >
      {/* Real official game cover — exact aspect-[2/1] keeps logos & characters unclipped! */}
      <button
        type="button"
        disabled={!isAvailable}
        onClick={() => onToggle(game.title)}
        style={{ backgroundColor: media.bg }}
        className="relative aspect-[2/1] w-full overflow-hidden rounded-2xl text-left"
      >
        <img
          src={media.src}
          alt={game.title}
          loading="lazy"
          className={`h-full w-full ${media.fit} transition-transform duration-500 ease-out group-hover:scale-105`}
        />

        {/* Top-right SKO-style wishlist/select heart circle (stays off titles) */}
        <span
          className={`absolute top-2 right-2 flex h-7 w-7 items-center justify-center rounded-full bg-white/95 shadow-md transition-transform duration-200 group-hover:scale-110 ${
            selected ? 'text-[#E11D48]' : 'text-[#6B7280]'
          }`}
        >
          <Heart className={`h-3.5 w-3.5 ${selected ? 'fill-[#E11D48]' : ''}`} />
        </span>
      </button>

      {/* SKO product card metadata — badge lives cleanly here, never covering cover art */}
      <div className="mt-3 flex flex-1 flex-col justify-between px-0.5">
        <div>
          <div className="flex items-center justify-between gap-2">
            <span className="truncate font-mono text-[10px] font-bold uppercase tracking-wider text-[#0B5CFF]">
              {game.genre}
            </span>
            {game.badge && (
              <span className="shrink-0 rounded bg-[#EFF4FF] px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase tracking-wide text-[#0B5CFF]">
                {game.badge}
              </span>
            )}
          </div>
          <h4 className="mt-1 truncate font-display text-sm font-extrabold uppercase text-[#0A0A0A]">
            {game.title}
          </h4>
          <p className="mt-0.5 line-clamp-1 text-xs text-[#6B7280]">{game.subtitle}</p>
        </div>

        <div className="mt-3 flex items-center justify-between gap-2">
          <span className="rounded-md border border-[#E5E7EB] bg-[#F8F9FB] px-2 py-0.5 text-[10px] font-semibold text-[#374151]">
            {game.players}
          </span>
          <span className="font-mono text-[10px] font-bold text-[#047857]">FREE PRE-LOAD</span>
        </div>

        <button
          type="button"
          disabled={!isAvailable}
          onClick={() => onToggle(game.title)}
          className={`mt-3 flex w-full items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-bold transition ${
            !isAvailable
              ? 'cursor-not-allowed bg-[#E5E7EB] text-[#6B7280]'
              : selected
              ? 'bg-[#0B5CFF] text-white hover:bg-[#0043CC]'
              : 'btn-ink'
          }`}
        >
          {selected ? (
            <>
              <Check className="h-3.5 w-3.5" strokeWidth={3} />
              <span>Added to PS5</span>
            </>
          ) : (
            <>
              <Plus className="h-3.5 w-3.5" strokeWidth={2.5} />
              <span>Add Game</span>
            </>
          )}
        </button>
      </div>
    </article>
  );
}
