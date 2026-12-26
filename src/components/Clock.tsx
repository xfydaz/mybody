import { useState, useEffect } from "react";
export function Clock() {
  const [time, set] = useState(new Date());
  useEffect(() => {
    const id = setInterval(() => set(new Date()), 1000);
    return () => clearInterval(id);
  }, []);
  const part = (n: number) => String(n).padStart(2, "0");
  return (
    <time className="clock">
      {part(time.getHours())}
      <span>:</span>
      {part(time.getMinutes())}
      <small>{part(time.getSeconds())}</small>
    </time>
  );
}
