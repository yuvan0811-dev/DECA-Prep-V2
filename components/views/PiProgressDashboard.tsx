'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { TrendingDown, TrendingUp } from 'lucide-react';
import { useTheme } from '@/context/ThemeContext';
import { StudyStatistics } from '@/types/deca';

type ChartMode = 'overall' | 'topics';

interface PiProgressDashboardProps {
  statistics: StudyStatistics;
  selectedAreaPrefix: string | null;
  onSelectAreaPrefix: (prefix: string | null) => void;
}

const LIGHT_TOPIC_COLORS = ['#0068C9', '#D97706', '#059669'];
const DARK_TOPIC_COLORS = ['#6380FF', '#FB923C', '#34D399'];

interface TooltipEntry {
  name?: string;
  value?: number | string;
  color?: string;
  payload?: Record<string, unknown>;
}

function SimpleTrendTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: TooltipEntry[];
  label?: string;
}) {
  if (!active || !payload || payload.length === 0) return null;
  const first = payload[0]?.payload ?? {};
  const examTitle = typeof first.examTitle === 'string' ? first.examTitle : null;

  return (
    <div className="min-w-[180px] rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3.5 py-2.5 shadow-lg">
      <p className="font-display text-xs font-semibold text-[var(--ink-primary)]">{label}</p>
      {examTitle && (
        <p className="mt-0.5 max-w-[220px] truncate text-[11px] text-[var(--ink-muted)]">
          {examTitle}
        </p>
      )}
      <div className="mt-2 space-y-1">
        {payload.map((entry, idx) => {
          if (entry.value === undefined || entry.value === null) return null;
          return (
            <div key={`${entry.name}-${idx}`} className="flex items-center justify-between gap-4 text-xs">
              <span className="flex items-center gap-2 text-[var(--ink-secondary)]">
                <span
                  className="inline-block h-2 w-2 rounded-xs shrink-0"
                  style={{ backgroundColor: entry.color || 'var(--accent)' }}
                />
                <span className="truncate max-w-[140px]">{entry.name}</span>
              </span>
              <span className="font-mono font-semibold tabular-nums text-[var(--ink-primary)]">
                {entry.value}%
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function TopicBarTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: Array<{
    payload?: {
      name: string;
      accuracy: number;
      correct: number;
      missed: number;
      total: number;
    };
  }>;
}) {
  if (!active || !payload || !payload[0]?.payload) return null;
  const row = payload[0].payload;
  return (
    <div className="min-w-[190px] rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3.5 py-2.5 shadow-lg">
      <p className="font-display text-xs font-semibold text-[var(--ink-primary)]">{row.name}</p>
      <div className="mt-2 space-y-1 text-xs">
        <div className="flex items-center justify-between gap-4">
          <span className="text-[var(--ink-muted)]">Accuracy</span>
          <span className="font-mono font-semibold tabular-nums text-[var(--ink-primary)]">
            {row.accuracy}%
          </span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="text-[var(--ink-muted)]">Correct</span>
          <span className="font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
            {row.correct} of {row.total}
          </span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="text-[var(--ink-muted)]">Missed</span>
          <span className="font-mono tabular-nums text-[var(--accent-warm)]">{row.missed}</span>
        </div>
      </div>
    </div>
  );
}

export function PiProgressDashboard({
  statistics,
  selectedAreaPrefix,
  onSelectAreaPrefix,
}: PiProgressDashboardProps) {
  const { theme } = useTheme();
  const [hasMounted, setHasMounted] = useState(false);
  const [mode, setMode] = useState<ChartMode>('overall');

  useEffect(() => {
    setHasMounted(true);
  }, []);

  const isDark = theme === 'dark';
  const gridStroke = isDark ? 'rgba(148, 163, 184, 0.14)' : 'rgba(23, 26, 33, 0.08)';
  const axisColor = isDark ? '#94A3B8' : '#6E7482';
  const primaryColor = isDark ? '#6380FF' : '#0068C9';
  const strongColor = isDark ? '#34D399' : '#059669';
  const focusColor = isDark ? '#FB923C' : '#D97706';
  const topicColors = isDark ? DARK_TOPIC_COLORS : LIGHT_TOPIC_COLORS;

  // Top 3 most-tested instructional areas for clean comparison
  const topTopics = useMemo(
    () => statistics.areaSummaries.slice(0, 3),
    [statistics.areaSummaries]
  );

  // Topics sorted lowest accuracy first so areas needing focus appear right at the top
  const topicBarData = useMemo(
    () =>
      [...statistics.areaSummaries]
        .sort((a, b) => a.accuracy - b.accuracy || b.missed - a.missed)
        .slice(0, 7)
        .map((a) => ({
          ...a,
          shortName: a.name.length > 22 ? `${a.name.slice(0, 21)}…` : a.name,
        })),
    [statistics.areaSummaries]
  );

  const timelineData = useMemo(() => {
    return statistics.timeline.map((pt) => {
      const row: Record<string, string | number | null> = {
        label: `Session ${pt.sessionIndex}`,
        examTitle: pt.examTitle,
        score: pt.overallAccuracy,
      };
      for (const topic of topTopics) {
        row[`topic_${topic.prefix}`] =
          pt.areaCumulative[topic.prefix] !== undefined ? pt.areaCumulative[topic.prefix] : null;
      }
      return row;
    });
  }, [statistics.timeline, topTopics]);

  const scoreDelta = useMemo(() => {
    if (statistics.timeline.length < 2) return null;
    const first = statistics.timeline[0].overallAccuracy;
    const latest = statistics.timeline[statistics.timeline.length - 1].overallAccuracy;
    return Math.round((latest - first) * 10) / 10;
  }, [statistics.timeline]);

  const hasTopics = topTopics.length > 0;
  const activeMode: ChartMode = hasTopics ? mode : 'overall';
  const barChartHeight = Math.max(190, topicBarData.length * 42 + 24);

  return (
    <section className="space-y-6">
      {/* Chart 1: Simple Score Progress Over Time */}
      <div className="rounded-2xl studio-card p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--border-subtle)] pb-4">
          <div>
            <div className="flex flex-wrap items-center gap-3">
              <h2 className="font-display text-base font-semibold text-[var(--ink-primary)]">
                Score progress over time
              </h2>
              {scoreDelta !== null && (
                <span
                  className={`inline-flex items-center gap-1 font-mono text-xs font-semibold tabular-nums ${
                    scoreDelta > 0
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : scoreDelta < 0
                      ? 'text-[var(--accent-warm)]'
                      : 'text-[var(--ink-muted)]'
                  }`}
                >
                  {scoreDelta >= 0 ? (
                    <TrendingUp className="h-3.5 w-3.5" />
                  ) : (
                    <TrendingDown className="h-3.5 w-3.5" />
                  )}
                  <span>
                    {scoreDelta > 0 ? `+${scoreDelta}%` : `${scoreDelta}%`} since Session 1
                  </span>
                </span>
              )}
            </div>
            <p className="mt-1 text-xs text-[var(--ink-secondary)]">
              {activeMode === 'overall'
                ? 'Your score on each completed session compared to the 80% mastery goal.'
                : 'Cumulative accuracy over time across your 3 most-practiced DECA topics.'}
            </p>
          </div>

          {hasTopics && (
            <div className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-1">
              <button
                type="button"
                onClick={() => setMode('overall')}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  activeMode === 'overall'
                    ? 'bg-[var(--bg-surface)] text-[var(--ink-primary)] font-semibold shadow-xs'
                    : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                }`}
              >
                Overall score
              </button>
              <button
                type="button"
                onClick={() => setMode('topics')}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  activeMode === 'topics'
                    ? 'bg-[var(--bg-surface)] text-[var(--ink-primary)] font-semibold shadow-xs'
                    : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                }`}
              >
                Top 3 topics
              </button>
            </div>
          )}
        </div>

        {/* Clean 3-item legend when viewing Top 3 topics */}
        {activeMode === 'topics' && topTopics.length > 0 && (
          <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs">
            {topTopics.map((topic, idx) => (
              <span key={topic.prefix} className="inline-flex items-center gap-2 text-[var(--ink-secondary)]">
                <span
                  className="h-2.5 w-2.5 rounded-xs shrink-0"
                  style={{ backgroundColor: topicColors[idx % topicColors.length] }}
                />
                <span>{topic.name}</span>
                <span className="font-mono font-semibold tabular-nums text-[var(--ink-primary)]">
                  {topic.accuracy}%
                </span>
              </span>
            ))}
          </div>
        )}

        <div className="mt-5 h-[250px] w-full">
          {!hasMounted ? (
            <div className="h-full w-full animate-pulse rounded-xl bg-[var(--bg-subtle)]" />
          ) : activeMode === 'overall' ? (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={timelineData} margin={{ top: 12, right: 16, left: -14, bottom: 4 }}>
                <defs>
                  <linearGradient id="decaSimpleScoreFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={primaryColor} stopOpacity={0.28} />
                    <stop offset="95%" stopColor={primaryColor} stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                <XAxis
                  dataKey="label"
                  stroke={axisColor}
                  tick={{ fontSize: 11, fill: axisColor }}
                  tickLine={false}
                  axisLine={false}
                />
                <YAxis
                  domain={[0, 100]}
                  ticks={[0, 25, 50, 75, 100]}
                  stroke={axisColor}
                  tick={{ fontSize: 11, fill: axisColor }}
                  tickFormatter={(v: number) => `${v}%`}
                  tickLine={false}
                  axisLine={false}
                />
                <Tooltip content={<SimpleTrendTooltip />} />
                <ReferenceLine
                  y={80}
                  stroke={strongColor}
                  strokeDasharray="4 4"
                  strokeOpacity={0.6}
                  label={{
                    value: '80% goal',
                    position: 'insideTopRight',
                    fill: strongColor,
                    fontSize: 11,
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="score"
                  name="Score"
                  stroke={primaryColor}
                  strokeWidth={2.5}
                  fill="url(#decaSimpleScoreFill)"
                  dot={{ r: 4, fill: primaryColor, strokeWidth: 0 }}
                  activeDot={{ r: 6 }}
                />
              </AreaChart>
            </ResponsiveContainer>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={timelineData} margin={{ top: 12, right: 16, left: -14, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                <XAxis
                  dataKey="label"
                  stroke={axisColor}
                  tick={{ fontSize: 11, fill: axisColor }}
                  tickLine={false}
                  axisLine={false}
                />
                <YAxis
                  domain={[0, 100]}
                  ticks={[0, 25, 50, 75, 100]}
                  stroke={axisColor}
                  tick={{ fontSize: 11, fill: axisColor }}
                  tickFormatter={(v: number) => `${v}%`}
                  tickLine={false}
                  axisLine={false}
                />
                <Tooltip content={<SimpleTrendTooltip />} />
                <ReferenceLine
                  y={80}
                  stroke={strongColor}
                  strokeDasharray="4 4"
                  strokeOpacity={0.55}
                  label={{
                    value: '80% goal',
                    position: 'insideTopRight',
                    fill: strongColor,
                    fontSize: 11,
                  }}
                />
                {topTopics.map((topic, idx) => {
                  const color = topicColors[idx % topicColors.length];
                  return (
                    <Line
                      key={topic.prefix}
                      type="monotone"
                      dataKey={`topic_${topic.prefix}`}
                      name={topic.name}
                      stroke={color}
                      strokeWidth={2.5}
                      dot={{ r: 4, fill: color, strokeWidth: 0 }}
                      activeDot={{ r: 6 }}
                      connectNulls
                    />
                  );
                })}
              </LineChart>
            </ResponsiveContainer>
          )}
        </div>

        {statistics.timeline.length === 1 && (
          <p className="mt-3 text-xs text-[var(--ink-muted)]">
            Complete one more session to see your trend line develop over time.
          </p>
        )}
      </div>

      {/* Chart 2: Simple Accuracy by Topic Bar Chart */}
      {topicBarData.length > 0 && (
        <div className="rounded-2xl studio-card p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--border-subtle)] pb-4">
            <div>
              <h2 className="font-display text-base font-semibold text-[var(--ink-primary)]">
                Accuracy by topic
              </h2>
              <p className="mt-1 text-xs text-[var(--ink-secondary)]">
                Sorted from lowest to highest so weak areas stand out first. Click any bar to filter
                the table below.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-4 text-[11px] text-[var(--ink-muted)]">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-xs" style={{ backgroundColor: focusColor }} />
                Needs focus (&lt;60%)
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-xs" style={{ backgroundColor: primaryColor }} />
                Improving (60–79%)
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-xs" style={{ backgroundColor: strongColor }} />
                Strong (80%+)
              </span>
              {selectedAreaPrefix && (
                <button
                  type="button"
                  onClick={() => onSelectAreaPrefix(null)}
                  className="font-semibold text-[var(--accent-text)] hover:underline cursor-pointer"
                >
                  Clear filter
                </button>
              )}
            </div>
          </div>

          <div className="mt-4 w-full" style={{ height: `${barChartHeight}px` }}>
            {!hasMounted ? (
              <div className="h-full w-full animate-pulse rounded-xl bg-[var(--bg-subtle)]" />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={topicBarData}
                  layout="vertical"
                  margin={{ top: 6, right: 48, left: 8, bottom: 6 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} horizontal={false} />
                  <XAxis
                    type="number"
                    domain={[0, 100]}
                    ticks={[0, 25, 50, 75, 100]}
                    stroke={axisColor}
                    tick={{ fontSize: 11, fill: axisColor }}
                    tickFormatter={(v: number) => `${v}%`}
                    tickLine={false}
                    axisLine={false}
                  />
                  <YAxis
                    type="category"
                    dataKey="shortName"
                    width={156}
                    stroke={axisColor}
                    tick={{ fontSize: 12, fill: isDark ? '#CBD5E1' : '#334155' }}
                    tickLine={false}
                    axisLine={false}
                  />
                  <Tooltip content={<TopicBarTooltip />} cursor={{ fill: gridStroke }} />
                  <ReferenceLine
                    x={80}
                    stroke={strongColor}
                    strokeDasharray="4 4"
                    strokeOpacity={0.5}
                  />
                  <Bar
                    dataKey="accuracy"
                    radius={[0, 6, 6, 0]}
                    barSize={22}
                    onClick={(_entry, index) => {
                      const prefix =
                        typeof index === 'number' ? topicBarData[index]?.prefix : null;
                      if (prefix) {
                        onSelectAreaPrefix(selectedAreaPrefix === prefix ? null : prefix);
                      }
                    }}
                    className="cursor-pointer"
                  >
                    {topicBarData.map((entry) => {
                      const isSelected = selectedAreaPrefix === entry.prefix;
                      const fill =
                        entry.accuracy >= 80
                          ? strongColor
                          : entry.accuracy >= 60
                          ? primaryColor
                          : focusColor;
                      return (
                        <Cell
                          key={entry.prefix}
                          fill={fill}
                          fillOpacity={selectedAreaPrefix && !isSelected ? 0.32 : 0.92}
                        />
                      );
                    })}
                    <LabelList
                      dataKey="accuracy"
                      position="right"
                      formatter={(val: unknown) => `${val ?? 0}%`}
                      style={{
                        fontSize: 11,
                        fontWeight: 600,
                        fill: isDark ? '#F1F5F9' : '#171A21',
                        fontFamily: 'var(--font-mono)',
                      }}
                    />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
