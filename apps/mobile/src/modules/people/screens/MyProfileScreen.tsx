import React, { useCallback } from 'react';
import { ScrollView, StyleSheet, Text } from 'react-native';
import { myBank, myContact, myProfile } from '../api';
import { useLoad } from '../../../core/useLoad';
import { BankForm } from './BankForm';
import { ContactForm } from './ContactForm';

export function MyProfileScreen() {
  const load = useCallback(async () => {
    const [profile, contact, bank] = await Promise.all([myProfile(), myContact(), myBank()]);
    return { profile, contact, bank };
  }, []);
  const { data, error, run, reload } = useLoad(load);
  const after = (work: () => Promise<unknown>) => run(() => work().then(reload));

  if (!data) return <Text style={styles.container}>{error || 'Loading'}</Text>;
  const { profile, contact, bank } = data;
  const facts = [
    profile.name,
    profile.email,
    profile.job?.employeeCode,
    profile.job?.designation,
    profile.job?.joiningDate && `Joined ${profile.job.joiningDate}`,
    profile.managerName && `Manager: ${profile.managerName}`,
  ].filter(Boolean);

  return (
    <ScrollView contentContainerStyle={styles.container}>
      {!!error && <Text style={styles.error}>{error}</Text>}
      {facts.map(fact => (
        <Text key={String(fact)}>{fact}</Text>
      ))}
      <ContactForm phone={profile.phone} contact={contact} save={after} />
      <BankForm bank={bank} save={after} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, gap: 8 },
  error: { color: '#b00020' },
});
