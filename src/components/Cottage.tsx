import { useState, useEffect } from "react";
export function Cottage() {
  const [hour, setHour] = useState(() => new Date().getHours());
  useEffect(() => {
    const clock = setInterval(() => setHour(new Date().getHours()), 30000);
    return () => clearInterval(clock);
  }, []);
  const night = hour >= 19 || hour < 6;
  return (
    <svg
      aria-hidden="true"
      className={
        "cottage " + (night ? "night" : hour >= 16 || hour < 8 ? "dusk" : "day")
      }
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 520 210"
      fill="none"
      stroke="#544c40"
      strokeWidth="1.65"
      strokeLinejoin="round"
      strokeLinecap="round"
    >
      <defs>
        <g id="hut-tree">
          <path d="M0 0v-22" strokeWidth="3" />
          <path
            d="M0-110 -11-75 -6-77 -18-53 -11-55 -23-29 -15-31 -26-11Q-3-6 23-12L14-33 21-31 10-58 16-55 6-80 10-79Z"
            fill="#a6a38b"
          />
          <path d="M0-85V-5m0-56-7-8m7 18 7-7m-7 21-12-12M0-24l14-13M0-13l-11-11" />
        </g>
        <pattern
          id="hut-tiles"
          width="10"
          height="10"
          patternUnits="userSpaceOnUse"
          patternTransform="skewX(-30)"
        >
          <path d="M1 0v10" stroke="#f1eadd" strokeWidth="1" />
        </pattern>
        <path id="hut-bird" d="M0 0Q7-1 12 6Q12 0 22-4" />
        <g id="hut-bush" fill="#d2ccba">
          <path d="M-25 0q-7-18 8-15 1-22 16-10 13-20 22 6 15 1 5 19Z" />
          <path d="m0-2-8-12m14 12 8-16" />
        </g>
        <g id="hut-cloud" stroke="none" fill="#fffdf6">
          <path d="M0 12Q4 2 17 6C22-13 48-8 49 5Q57 1 62 9Q73 7 77 12Z" />
        </g>
        <path
          id="hut-leaf"
          fill="#bd7f44"
          stroke="none"
          d="M0 0Q0-10 15-8Q13 3 0 0"
        />
        <path
          id="hut-star"
          fill="#fff8dc"
          stroke="none"
          d="M0 -7Q1 0 6 0Q1 1 0 7Q-1 1 -6 0Q-1 0 0 -7"
        />
      </defs>
      {night && (
        <>
          <path
            fill="#778197"
            stroke="none"
            d="M53 160 Q79 78 136 70C192 64 220 6 307 11S453 37 481 159Z"
          />
          {[
            [202, 64],
            [236, 41],
            [281, 27],
            [397, 49],
            [426, 78],
            [155, 94],
            [113, 107],
            [363, 35],
          ].map(([x, y], i) => (
            <use
              key={i}
              className="star-pulse"
              href="#hut-star"
              x={x}
              y={y}
              style={{ animationDelay: -i * 0.57 + "s" }}
            />
          ))}
        </>
      )}
      <circle
        id="hut-sun"
        cx="346"
        cy={night ? 47 : 67}
        r={night ? 23 : 47}
        fill={night ? "#fff0bc" : hour >= 16 ? "#df9263" : "#e5b474"}
        stroke="none"
      />
      <g id="sky-clouds" opacity={night ? 0.27 : 0.87}>
        <use href="#hut-cloud" x="46" y="68" />
        <use href="#hut-cloud" x="380" y="75" />
      </g>
      <g stroke="#aca493">
        <path d="M28 172Q156 68 249 117T491 140" fill="#ddd6c7" />
        <path d="M98 165Q219 156 353 99Q429 68 500 161" fill="#cbc4b0" />
        <path d="M48 180Q162 147 278 170T490 172" fill="#e7e1d3" />
        <path id="hut-breeze" d="M52 95h92m-51-6h31m212-33h96m-50-6h37" />
      </g>
      <g id="hut-flock" opacity={night ? 0 : 1}>
        <use href="#hut-bird" x="205" y="35" />
        <use href="#hut-bird" transform="translate(239 24) scale(.65)" />
        <use href="#hut-bird" transform="translate(241 51) scale(.46)" />
      </g>
      <use href="#hut-tree" transform="translate(131,173) scale(.7 1.1)" />
      <use href="#hut-tree" transform="translate(164,173) scale(.93 1.35)" />
      <use href="#hut-tree" transform="translate(397 177) scale(.9 1.12)" />
      <use href="#hut-tree" transform="translate(434,177) scale(.7 .86)" />
      <path d="M186 169V112L234 63 280 111V169Z" fill="#f6f1e5" />
      <path d="M280 112H377V169H280Z" fill="#dbceb8" />
      <path d="M318 88V48h16v50" fill="#f2ead8" />
      <path d="M315 46h22v6h-22Z" fill="#938372" />
      <path d="M233 60H340L389 119H279Z" fill="#766c5c" />
      <path d="M233 60H340L389 119H279Z" fill="url(#hut-tiles)" />
      <path d="M174 119 233 56 292 119H281L233 69 186 119Z" fill="#af8870" />
      <path d="M223 170v-35a11 11 0 0 1 22 0v35Z" fill="#9a8064" />
      <circle cx="239" cy="149" r="1.3" />
      <circle cx="233" cy="100" r="8" fill="#dfbf8d" />
      <path d="M225 100h16m-8-8v16" />
      <path
        d="M302 132h20v21h-20zm39 0h20v21h-20z"
        className="lit-window"
        fill="#ffe1a6"
      />
      <path d="M312 132v21m39-21v21m-49-12h20m19 0h20" />
      <path
        id="hut-mist"
        d="M346 39q-20-6-3-14t1-17M338 37q-10-4-6-10"
        stroke="#978d7a"
      />
      <use href="#hut-bush" x="187" y="171" />
      <use href="#hut-bush" x="388" y="173" />
      <use href="#hut-bush" transform="translate(98 177) scale(.63)" />
      <path d="M59 178Q149 166 218 172m30 0q106-6 226 6M95 187h47m276-1h29m-297-6h26m140 3h46m-133-11q-39 12 0 29m11-29q-14 13 40 29" />
      <g transform="translate(275 173)" fill="#635647" stroke="#544c40">
        <path
          className="cat-tail"
          d="M5-1Q23 1 21-8T30-16"
          fill="none"
          strokeWidth="5"
        />
        <path d="M-8 0Q-12-7-6-16L-8-26-2-22H3L9-27 7-15Q13-5 9 0Z" />
        <path d="M-7-14Q0-11 7-14" stroke="#dca473" strokeWidth="2" />
      </g>
      {[0, 1, 2, 3].map((n) => (
        <g
          key={n}
          className={"falling " + (n % 2 ? "near" : "far")}
          style={{ animationDelay: -n * 3.7 + "s" }}
        >
          <use href="#hut-leaf" x={n % 2 ? 381 : 66} y={n % 2 ? 90 : 72} />
        </g>
      ))}
    </svg>
  );
}
