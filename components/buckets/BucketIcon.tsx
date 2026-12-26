import React from 'react';
import {
  Home,
  Sparkles,
  GraduationCap,
  TrendingUp,
  PiggyBank,
  CreditCard,
  Users,
  Heart,
  Tag,
} from 'lucide-react-native';
import { BucketType, getBucketMeta } from '../../constants/bucketTypes';

interface BucketIconProps {
  bucket?: BucketType | string | null;
  size?: number;
  color?: string;
}

export const BucketIcon: React.FC<BucketIconProps> = ({ bucket, size = 16, color }) => {
  const meta = getBucketMeta(bucket);
  const resolvedColor = color ?? meta.color;

  switch (meta.icon) {
    case 'Home':
      return <Home size={size} color={resolvedColor} />;
    case 'Sparkles':
      return <Sparkles size={size} color={resolvedColor} />;
    case 'GraduationCap':
      return <GraduationCap size={size} color={resolvedColor} />;
    case 'TrendingUp':
      return <TrendingUp size={size} color={resolvedColor} />;
    case 'PiggyBank':
      return <PiggyBank size={size} color={resolvedColor} />;
    case 'CreditCard':
      return <CreditCard size={size} color={resolvedColor} />;
    case 'Users':
      return <Users size={size} color={resolvedColor} />;
    case 'Heart':
      return <Heart size={size} color={resolvedColor} />;
    default:
      return <Tag size={size} color={resolvedColor} />;
  }
};
