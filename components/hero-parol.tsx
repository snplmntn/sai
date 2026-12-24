"use client";

import { useEffect } from "react";
import { setMuted as muteToys } from "@/components/clackables/engine/sfx";
import { Parol } from "@/components/clackables/parol";
import { isMuted, subscribe } from "@/lib/sfx";

// A parol hanging from the nav bar's lower edge, over the car.
export function HeroParol() {
  // the lantern brings its own sound engine; the nav's speaker button mutes it too
  useEffect(() => {
    const sync = () => muteToys(isMuted());
    sync();
    return subscribe(sync);
  }, []);

  return (
    <div data-own-sound className="absolute top-16 left-1/2 h-[25svh] w-[24svh] -translate-x-1/2 md:left-[min(50%+301px,100%-319px)] md:h-[22svh]">
      {/* the string ends inside the lantern's loop, 5% down its box */}
      <div aria-hidden className="absolute top-0 left-1/2 h-[5%] w-[1.5px] -translate-x-1/2 bg-ink" />
      <Parol className="pointer-events-auto" style={{ aspectRatio: "auto" }} />
    </div>
  );
}
