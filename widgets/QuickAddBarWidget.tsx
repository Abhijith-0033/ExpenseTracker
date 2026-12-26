'use no memo';
import React from 'react';
import { FlexWidget, SvgWidget, TextWidget } from 'react-native-android-widget';
import { HomeWidgetsConfig, QuickAddActionKey, WIDGET_THEMES } from './widgetConfig';
import { buildQuickActionIconSvg } from './widgetSvg';

interface QuickAddBarWidgetProps {
  config: HomeWidgetsConfig['quickAdd'];
  width?: number;
  height?: number;
}

const ACTION_META: Record<
  QuickAddActionKey,
  { label: string; shortLabel: string; uri: string; tint: string }
> = {
  expense: {
    label: 'Expense',
    shortLabel: 'Exp',
    uri: 'gastos://(tabs)/add',
    tint: '#F87171',
  },
  income: {
    label: 'Income',
    shortLabel: 'Inc',
    uri: 'gastos://add-income',
    tint: '#4ADE80',
  },
  transfer: {
    label: 'Transfer',
    shortLabel: 'Move',
    uri: 'gastos://add-transfer',
    tint: '#60A5FA',
  },
  salary_hub: {
    label: 'Salary Hub',
    shortLabel: 'Salary',
    uri: 'gastos://salary-hub',
    tint: '#FBBF24',
  },
};

export function QuickAddBarWidget({ config, width = 300 }: QuickAddBarWidgetProps) {
  'use no memo';
  const theme = WIDGET_THEMES[config.theme] ?? WIDGET_THEMES.obsidian;
  const isCompact = config.size === 'compact' || width < 220;
  const actions = (config.actions?.length ? config.actions : ['expense', 'income', 'transfer', 'salary_hub']) as QuickAddActionKey[];

  return (
    <FlexWidget
      style={{
        height: 'match_parent',
        width: 'match_parent',
        backgroundColor: theme.background as any,
        borderRadius: 20,
        borderWidth: 1,
        borderColor: theme.border as any,
        paddingHorizontal: 10,
        paddingVertical: 8,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
      }}
    >
      {actions.map((key, idx) => {
        const meta = ACTION_META[key];
        const iconSvg = buildQuickActionIconSvg(key, meta.tint, isCompact ? 16 : 18);
        return (
          <FlexWidget
            key={key}
            clickAction="OPEN_URI"
            clickActionData={{ uri: meta.uri }}
            style={{
              flex: 1,
              height: 'match_parent',
              backgroundColor: theme.surface as any,
              borderRadius: 14,
              borderWidth: 1,
              borderColor: theme.border as any,
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              marginLeft: idx === 0 ? 0 : 6,
              paddingVertical: 4,
              paddingHorizontal: 4,
            }}
          >
            <SvgWidget svg={iconSvg} style={{ width: isCompact ? 16 : 18, height: isCompact ? 16 : 18 }} />
            <TextWidget
              text={isCompact ? meta.shortLabel : meta.label}
              maxLines={1}
              style={{
                fontSize: isCompact ? 9 : 10,
                fontWeight: '700',
                color: theme.textPrimary as any,
                marginTop: 3,
              }}
            />
          </FlexWidget>
        );
      })}
    </FlexWidget>
  );
}
