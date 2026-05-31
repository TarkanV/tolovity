/**
 * Parses strings like "1h 30m", "90m", "1.5h", "2:15", or "1d" into raw seconds.
 */
/**
 * Parses strings like "1h 30m", "90m", "1.5h", "2:15", or "1d" 
 * and returns a decimal value relative to the 'unit' parameter.
 */
export function parseTimeString(input: string, unit: 'seconds' | 'minutes' | 'days' = 'seconds'): number {
    if (!input) return 0;
    let totalSeconds = 0;
    const str = input.toLowerCase().trim();

    // 1. Check for HH:MM format
    if (str.includes(':')) {
        const parts = str.split(':');
        const h = parseInt(parts[0]) || 0;
        const m = parseInt(parts[1]) || 0;
        totalSeconds = (h * 3600) + (m * 60);
    } else {
        // 2. Extract units via Regex
        const daysMatch = str.match(/([\d.]+)\s*d/);
        const hoursMatch = str.match(/([\d.]+)\s*h/);
        const minutesMatch = str.match(/([\d.]+)\s*m/);
        const secondsMatch = str.match(/([\d.]+)\s*s/);

        if (daysMatch) totalSeconds += parseFloat(daysMatch[1]) * 86400;
        if (hoursMatch) totalSeconds += parseFloat(hoursMatch[1]) * 3600;
        if (minutesMatch) totalSeconds += parseFloat(minutesMatch[1]) * 60;
        if (secondsMatch) totalSeconds += parseFloat(secondsMatch[1]);
        
        // --- WHAT CHANGED: Fixed the Fallback Logic ---
        // If it's a raw number (no 'd', 'h', etc.), we assume it IS the unit requested.
        // e.g., typing "1" in a 'days' field means 1 Day.
        if (totalSeconds === 0 && /^[\d.]+$/.test(str)) {
            const val = parseFloat(str);
            if (unit === 'days') totalSeconds = val * 86400;
            else if (unit === 'minutes') totalSeconds = val * 60;
            else totalSeconds = val;
        }
    }

    // 3. Convert total seconds back to the decimal scale of the requested unit
    if (unit === 'days') return totalSeconds / 86400;
    if (unit === 'minutes') return totalSeconds / 60;
    return totalSeconds;
}

// Helper to convert decimal units back to short strings for display
export function unitToShortString(value: number, unit: 'seconds' | 'minutes' | 'days'): string {
    let seconds = value;
    if (unit === 'days') seconds = value * 86400;
    if (unit === 'minutes') seconds = value * 60;
    return secondsToShortString(seconds);
}

export function formatMMSS(seconds: number): string {
    const s = Math.max(0, seconds);
    const m = Math.floor(s / 60).toString().padStart(2, '0');
    const sec = (s % 60).toString().padStart(2, '0');
    return `${m}:${sec}`;
}

export function formatDurationHHMM(seconds: number): string {
    const totalMinutes = Math.round(seconds / 60);
    if (totalMinutes <= 0 && seconds > 0) return "0h 01m"; // Floor at 1m if there is any activity
    if (totalMinutes <= 0) return "0h 00m";

    const h = Math.floor(totalMinutes / 60);
    const m = totalMinutes % 60;

    return `${h}h ${m.toString().padStart(2, '0')}m`;
}

/**
 * Converts seconds into a clean "Xh Ym" string for inputs.
 */
export function secondsToShortString(seconds: number): string {
    // Round to prevent floating point display errors (e.g. 59.9999s)
    const total = Math.round(seconds);
    if (total <= 0) return "";
    
    // --- WHAT CHANGED: Added Day extraction (86400s) ---
    const d = Math.floor(total / 86400);
    const h = Math.floor((total % 86400) / 3600);
    const m = Math.floor((total % 3600) / 60);
    const s = total % 60; 
    
    let result = "";
    if (d > 0) result += `${d}d `;
    if (h > 0) result += `${h}h `;
    if (m > 0 || (d === 0 && h === 0 && s === 0)) result += `${m}m `;

    if (s > 0) {
        result += `${s}s`;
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
    const weekday = d.toLocaleDateString('en-US', { weekday: 'short' });
    const day = d.getDate();
    return `${weekday}, ${day}`;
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


export function formatSlackTime(seconds: number): string {
    const total = Math.round(seconds);
    const pad = (n: number) => n.toString().padStart(2, '0');

    if (total < 3600) {
        const m = Math.floor(total / 60);
        const s = total % 60;
        return `${pad(m)}M${pad(s)}`;
    } else {
        const h = Math.floor(total / 3600);
        const m = Math.floor((total % 3600) / 60);
        return `${pad(h)}H${pad(m)}`;
    }
}