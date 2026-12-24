// True from Dec 1 to Jan 6 in Manila, every year: the hero wears its Christmas dress.
export function isHolidaySeason(date: Date): boolean {
  const part = (type: "month" | "day") =>
    Number(new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Manila", [type]: "numeric" }).format(date));
  return part("month") === 12 || (part("month") === 1 && part("day") <= 6);
}
