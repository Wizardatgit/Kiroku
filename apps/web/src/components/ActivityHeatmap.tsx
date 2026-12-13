'use client';

import React, { useState } from 'react';
import type { ActivityHeatmap as ActivityHeatmapData, HeatmapDay } from '@kiroku/shared';

export function ActivityHeatmap({ heatmap }: { heatmap: ActivityHeatmapData }) {
  const [hovered, setHovered] = useState<HeatmapDay | null>(null);

  return (
    <div className="rounded-[var(--k-radius)] bg-[var(--k-surface)] border border-[var(--k-border)] p-4 sm:p-6 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm sm:text-base font-semibold">52-Week Activity Heatmap</h2>
          <p className="text-xs text-[var(--k-text-3)] tabular-nums mt-0.5">
            {heatmap.totalEpisodes.toLocaleString()} {heatmap.totalEpisodes === 1 ? 'episode' : 'episodes'} logged across {heatmap.activeDays} {heatmap.activeDays === 1 ? 'active day' : 'active days'}
          </p>
        </div>
        <span className="text-xs text-[var(--k-text-2)] tabular-nums">
          {hovered
            ? `${hovered.date}: ${hovered.episodes} ep (${hovered.count} ${hovered.count === 1 ? 'update' : 'updates'})`
            : 'Hover a square to inspect'}
        </span>
      </div>

      <div className="overflow-x-auto pb-1">
        <div className="inline-flex gap-1">
          {heatmap.weeks.map((week, wIdx) => (
            <div key={wIdx} className="flex flex-col gap-1">
              {week.map((day) => (
                <button
                  key={day.date}
                  type="button"
                  onMouseEnter={() => setHovered(day)}
                  onFocus={() => setHovered(day)}
                  aria-label={`${day.date}: ${day.episodes} episodes`}
                  className="w-3 h-3 sm:w-3.5 sm:h-3.5 rounded-[3px] transition-transform hover:scale-125 focus:outline-none focus:ring-1 focus:ring-[var(--k-accent)]"
                  style={{ backgroundColor: `var(--k-heat-${day.level})` }}
                />
              ))}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
