import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

/** Synopses for a handful of highlighted works; the shared catalogue index stays light. */
export function useSynopses(ids: number[]) {
  const key = [...ids].sort((a, b) => a - b);
  return useQuery({
    queryKey: ['featured-synopses', key],
    enabled: key.length > 0,
    staleTime: 30 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.from('mangas').select('id,description').in('id', key);
      if (error) throw error;
      return new Map((data || []).map((row) => [row.id, row.description]));
    },
  });
}
