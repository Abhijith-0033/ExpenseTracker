import React from 'react';
import { View } from 'react-native';
import { useSubscription } from '../../hooks/useSubscription';
import { PremiumPreviewCard } from './PremiumPreviewCard';
import { SkeletonBox } from './SkeletonBox';

interface SubscriptionGateProps {
  title: string;
  subtitle: string;
  highlights: string[];
  previewSlot?: React.ReactNode;
  children: React.ReactNode;
}

/**
 * Wraps premium feature surfaces without blocking navigation; renders previewSlot + CTA for free tier.
 */
export const SubscriptionGate: React.FC<SubscriptionGateProps> = ({
  title,
  subtitle,
  highlights,
  previewSlot,
  children,
}) => {
  const { isPremium, loading } = useSubscription();

  if (loading) {
    return (
      <View style={{ padding: 16, gap: 12 }}>
        <SkeletonBox height={140} />
        <SkeletonBox height={90} />
      </View>
    );
  }

  if (isPremium) {
    return <>{children}</>;
  }

  return (
    <PremiumPreviewCard
      title={title}
      subtitle={subtitle}
      highlights={highlights}
      previewSlot={previewSlot}
    />
  );
};
