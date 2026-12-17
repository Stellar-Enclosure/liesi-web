import {
  WorkspaceOverflowTags,
  type WorkspaceOverflowTagItem,
} from '@stellar-enclosure/stellar-enclosure-web-shared'
import { Empty, Progress, Space, Tag, Typography } from 'antd'

export interface RewardCarrier {
  readonly rewardPlanCode: string
  readonly rewardDays: number
  readonly rewardAiCredits: number
}

export function formatPercent(numerator: number, denominator: number): string {
  if (denominator <= 0) return '0.0%'
  return `${((Math.max(0, numerator) * 100) / denominator).toFixed(1)}%`
}

export function buildRewardTagItems(
  record: RewardCarrier,
  daysUnit: string,
  creditsUnit: string,
): readonly WorkspaceOverflowTagItem[] {
  const items: WorkspaceOverflowTagItem[] = []
  if (record.rewardDays > 0 && record.rewardPlanCode) {
    items.push({
      key: 'plan',
      color: 'geekblue',
      label: `${record.rewardPlanCode} +${record.rewardDays}${daysUnit}`,
    })
  }
  if (record.rewardAiCredits > 0) {
    items.push({
      key: 'credits',
      color: 'gold',
      label: `+${record.rewardAiCredits.toLocaleString()} ${creditsUnit}`,
    })
  }
  return items
}

export function formatRewardFilterText(record: RewardCarrier): string {
  const parts: string[] = []
  if (record.rewardDays > 0 && record.rewardPlanCode) {
    parts.push(`${record.rewardPlanCode} +${record.rewardDays}`)
  }
  if (record.rewardAiCredits > 0) {
    parts.push(`+${record.rewardAiCredits}`)
  }
  return parts.join(' ')
}

export function RewardTagsCell({
  record,
  daysUnit,
  creditsUnit,
  emptyText = '—',
}: {
  readonly record: RewardCarrier
  readonly daysUnit: string
  readonly creditsUnit: string
  readonly emptyText?: string
}) {
  const items = buildRewardTagItems(record, daysUnit, creditsUnit)
  return (
    <WorkspaceOverflowTags
      items={items}
      maxVisible={2}
      tagMaxWidth={168}
      emptyText={emptyText}
    />
  )
}

export function InlineQuotaProgress({
  current,
  total,
  muted = false,
}: {
  readonly current: number
  readonly total: number
  readonly muted?: boolean
}) {
  const safeTotal = Math.max(0, total)
  const safeCurrent = Math.max(0, current)
  const pct = safeTotal > 0 ? Math.min(100, Math.round((safeCurrent * 100) / safeTotal)) : 0
  const strokeColor = muted ? '#94a3b8' : pct >= 100 ? '#f59e0b' : '#315acb'

  return (
    <span className="ls-inline-progress">
      <span className="ls-inline-progress-bar">
        <Progress
          percent={pct}
          size="small"
          showInfo={false}
          strokeColor={strokeColor}
          style={{ margin: 0 }}
        />
      </span>
      <span className="ls-inline-progress-text">
        {safeCurrent.toLocaleString()} / {safeTotal.toLocaleString()}
      </span>
    </span>
  )
}

export function ActivePausedTag({
  status,
  activeLabel,
  pausedLabel,
  archivedLabel,
}: {
  readonly status: string
  readonly activeLabel: string
  readonly pausedLabel: string
  readonly archivedLabel?: string
}) {
  if (status === 'ACTIVE') {
    return (
      <Tag color="success" style={{ margin: 0 }}>
        {activeLabel}
      </Tag>
    )
  }
  if (status === 'ARCHIVED' && archivedLabel) {
    return <Tag style={{ margin: 0 }}>{archivedLabel}</Tag>
  }
  return (
    <Tag color="default" style={{ margin: 0 }}>
      {pausedLabel}
    </Tag>
  )
}

export interface DonutSliceItem {
  readonly key: string
  readonly label: string
  readonly value: number
  readonly color: string
}

export function SvgDonutBreakdown({
  ariaLabel,
  centerLabel,
  centerValue,
  slices,
  noDataLabel,
}: {
  readonly ariaLabel: string
  readonly centerLabel: string
  readonly centerValue: string | number
  readonly slices: readonly DonutSliceItem[]
  readonly noDataLabel: string
}) {
  const total = slices.reduce((acc, s) => acc + Math.max(0, s.value), 0)
  const radius = 50
  const circumference = 2 * Math.PI * radius
  let cumulative = 0

  if (slices.length === 0) {
    return (
      <div style={{ height: 184, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={noDataLabel} />
      </div>
    )
  }

  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 20,
        minHeight: 184,
        flexWrap: 'wrap',
      }}
    >
      <svg width={136} height={136} viewBox="0 0 136 136" role="img" aria-label={ariaLabel}>
        <circle cx={68} cy={68} r={radius} fill="none" stroke="#f1f5f9" strokeWidth={16} />
        {total > 0 &&
          slices.map((slice) => {
            const safeVal = Math.max(0, slice.value)
            if (safeVal <= 0) return null
            const fraction = safeVal / total
            const dash = fraction * circumference
            const offset = -cumulative * circumference
            cumulative += fraction
            return (
              <circle
                key={slice.key}
                cx={68}
                cy={68}
                r={radius}
                fill="none"
                stroke={slice.color}
                strokeWidth={16}
                strokeDasharray={`${dash} ${Math.max(0, circumference - dash)}`}
                strokeDashoffset={offset}
                transform="rotate(-90 68 68)"
              />
            )
          })}
        <text
          x={68}
          y={64}
          textAnchor="middle"
          style={{ fontSize: 19, fontWeight: 700, fill: '#18253c' }}
        >
          {typeof centerValue === 'number' ? centerValue.toLocaleString() : centerValue}
        </text>
        <text x={68} y={82} textAnchor="middle" style={{ fontSize: 11, fill: '#64748b' }}>
          {centerLabel}
        </text>
      </svg>

      <div style={{ flex: '1 1 180px', minWidth: 160, display: 'flex', flexDirection: 'column', gap: 10 }}>
        {slices.map((slice) => {
          const pct = total > 0 ? ((Math.max(0, slice.value) * 100) / total).toFixed(1) : '0.0'
          return (
            <div
              key={slice.key}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
                fontSize: 13,
              }}
            >
              <Space size={8}>
                <span
                  style={{
                    width: 9,
                    height: 9,
                    borderRadius: '50%',
                    background: slice.color,
                    display: 'inline-block',
                  }}
                />
                <Typography.Text>{slice.label}</Typography.Text>
              </Space>
              <span>
                <Typography.Text strong>{slice.value.toLocaleString()}</Typography.Text>
                <Typography.Text type="secondary" style={{ fontSize: 12, marginLeft: 6 }}>
                  ({pct}%)
                </Typography.Text>
              </span>
            </div>
          )
        })}
      </div>
    </div>
  )
}
