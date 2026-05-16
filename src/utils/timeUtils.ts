/**
 * Parses strings like "1h 30m", "90m", "1.5h", "2:15", or "1d" into raw seconds.
 */
export function parseTimeString(input: string): number {
    if (!input) return 0;
    
    let totalSeconds = 0;
    const str = input.toLowerCase().trim();

    // Check for HH:MM format
    if (str.includes(':')) {
        const parts = str.split(':');
        const h = parseInt(parts[0]) || 0;
        const m = parseInt(parts[1]) || 0;
        return (h * 3600) + (m * 60);
    }

    // Regex to pull numbers followed by d, h, m, or s
    const daysMatch = str.match(/([\d.]+)\s*d/);
    const hoursMatch = str.match(/([\d.]+)\s*h/);
    const minutesMatch = str.match(/([\d.]+)\s*m/);
    const secondsMatch = str.match(/([\d.]+)\s*s/);

    if (daysMatch) totalSeconds += parseFloat(daysMatch[1]) * 86400;
    if (hoursMatch) totalSeconds += parseFloat(hoursMatch[1]) * 3600;
    if (minutesMatch) totalSeconds += parseFloat(minutesMatch[1]) * 60;
    if (secondsMatch) totalSeconds += parseFloat(secondsMatch[1]);

    // If it's just a raw number, assume minutes for convenience
    if (totalSeconds === 0 && /^\d+$/.test(str)) {
        totalSeconds = parseInt(str) * 60;
    }

    return Math.round(totalSeconds);
}

export function formatMMSS(seconds: number): string {
    const s = Math.max(0, seconds);
    const m = Math.floor(s / 60).toString().padStart(2, '0');
    const sec = (s % 60).toString().padStart(2, '0');
    return `${m}:${sec}`;
}

/**
 * Converts seconds into a clean "Xh Ym" string for inputs.
 */
export function secondsToShortString(seconds: number): string {
    if (!seconds || seconds <= 0) return "";
    
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const s = seconds % 60; 
    
    let result = "";
    if (h > 0) result += `${h}h `;
    if (m > 0) result += `${m}m `; // Always show minutes even if 0h


    if (s > 0) {
        result += `${s}s`;
    } else if (h === 0 && m === 0) {
        // Fallback for zero
        return "";
    }
    
    return result.trim();
}

export function getLocalDateString(d: Date): string {
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
}


export function parseLocalDateAtNoon(dateStr: string): Date {
    const [y, m, d] = dateStr.split('-').map(Number);
    return new Date(y, m - 1, d, 12, 0, 0, 0);
}


// IN src/utils/timeUtils.ts (Add to the bottom of the file)

/**
 * Returns "Month Year" (e.g., "May 2026")
 */
export function getMonthLabel(dateStr: string): string {
    const d = parseLocalDateAtNoon(dateStr);
    return d.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
}

/**
 * Returns the Monday of the week (e.g., "Week of May 11")
 */
export function getWeekStartLabel(dateStr: string): string {
    const d = parseLocalDateAtNoon(dateStr);
    const day = d.getDay();
    const diff = d.getDate() - day + (day === 0 ? -6 : 1); // Adjust for Sunday
    d.setDate(diff);
    const month = d.toLocaleDateString('en-US', { month: 'short' });
    return `Week of ${month} ${d.getDate()}`;
}

/**
 * Returns friendly day string (e.g., "Thursday, May 14")
 */
export function getDayLabel(dateStr: string): string {
    const d = parseLocalDateAtNoon(dateStr);
    return d.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' });
}



export function formatFriendlyDate(dateStr: string): string {
    if (!dateStr) return "";
    const d = parseLocalDateAtNoon(dateStr);
    const now = new Date();
    
    const options: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric' };
    
    // Only show the year if it's not the current year
    if (d.getFullYear() !== now.getFullYear()) {
        options.year = 'numeric';
    }
    
    return d.toLocaleDateString('en-US', options);
}