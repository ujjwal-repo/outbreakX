import { supabase } from './supabase';

export async function testSupabaseConnection() {
  const { data, error } = await supabase
    .from('locations')
    .select('id, name')
    .limit(6);

  if (error) {
    console.error('Connection failed:', error);
    return;
  }

  console.log('Supabase connected successfully!');
  console.table(data);
}