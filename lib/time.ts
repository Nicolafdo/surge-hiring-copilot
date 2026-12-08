export const fmtLK = (iso: string) =>
  new Date(iso).toLocaleString("en-GB", {
    timeZone: "Asia/Colombo",
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }) + " (Sri Lanka time)";

// Sri Lanka is UTC+05:30 all year, so the date and time typed by HR are read in that zone
export const lkToIso = (date: string, time: string) =>
  `${date}T${time}:00+05:30`;

export const isHttps = (s: string) => /^https:\/\//i.test(s.trim());
