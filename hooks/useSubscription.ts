import { useSubscriptionContext } from '../context/SubscriptionContext';

export function useSubscription() {
  return useSubscriptionContext();
}
