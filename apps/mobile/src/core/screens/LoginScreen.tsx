import React, { useEffect, useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { useTenant } from '@boilerplate/ui-common';
import {
  NativeButton,
  NativeErrorText,
  NativeTextField,
  nativeColors,
  nativeRadii,
  nativeSpacing,
} from '@boilerplate/ui-common/native';
import { apiGetTenantBranding } from '../api-client';
import type { TenantBranding } from '../api-client';

export function LoginScreen() {
  const { login, verifyTwoFactor } = useTenant();
  const [challenge, setChallenge] = useState('');
  const [code, setCode] = useState('');
  const [tenantSlug, setTenantSlug] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [branding, setBranding] = useState<TenantBranding | null>(null);

  useEffect(() => {
    const slug = tenantSlug.trim();
    if (!slug) {
      setBranding(null);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(() => {
      void apiGetTenantBranding(slug).then((result) => {
        if (!cancelled) setBranding(result);
      });
    }, 400);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [tenantSlug]);

  const handleLogin = async () => {
    if (!tenantSlug || !email || !password) {
      setError('Please fill in all fields');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      if (challenge) {
        await verifyTwoFactor(challenge, code.trim());
      } else {
        const result = await login(tenantSlug.trim().toLowerCase(), email.trim(), password);
        if (result.twoFactorRequired) setChallenge(result.partialToken);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Login failed');
    } finally {
      setLoading(false);
    }
  };

  if (challenge)
    return (
      <View style={styles.container}>
        <View style={styles.card}>
          <Text style={styles.title}>Two-factor authentication</Text>
          <NativeErrorText message={error} tone="dark" centered />
          <NativeTextField
            tone="dark"
            label="Authenticator or backup code"
            value={code}
            onChangeText={setCode}
            autoCapitalize="none"
          />
          <NativeButton label="Verify" onPress={handleLogin} disabled={loading} />
          <NativeButton
            label="Back"
            onPress={() => {
              setChallenge('');
              setCode('');
              setError(null);
            }}
          />
        </View>
      </View>
    );
  return (
    <View style={styles.container}>
      <View style={styles.card}>
        {branding?.logoUrl ? (
          <Image
            source={{ uri: branding.logoUrl }}
            style={styles.logo}
            resizeMode="contain"
            accessibilityLabel={branding.companyName ?? 'Company logo'}
          />
        ) : null}
        <Text style={styles.title}>Welcome Back</Text>
        <Text style={styles.subtitle}>
          {branding?.companyName ? `Sign in to ${branding.companyName}` : 'Sign in to your tenant account'}
        </Text>

        <NativeErrorText message={error} tone="dark" centered />

        <NativeTextField
          label="Tenant Slug"
          tone="dark"
          placeholder="e.g. acme"
          autoCapitalize="none"
          value={tenantSlug}
          onChangeText={setTenantSlug}
        />

        <NativeTextField
          label="Email"
          tone="dark"
          placeholder="you@example.com"
          autoCapitalize="none"
          keyboardType="email-address"
          value={email}
          onChangeText={setEmail}
        />

        <NativeTextField
          label="Password"
          tone="dark"
          placeholder="••••••••"
          secureTextEntry
          value={password}
          onChangeText={setPassword}
        />

        <NativeButton label="Sign In" onPress={handleLogin} loading={loading} style={styles.button} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: nativeColors.bgDark,
    justifyContent: 'center',
    padding: nativeSpacing.xl,
  },
  card: {
    backgroundColor: nativeColors.cardDark,
    borderRadius: nativeRadii.xl,
    padding: nativeSpacing.xxl,
  },
  logo: {
    height: 48,
    width: '100%',
    marginBottom: nativeSpacing.lg,
  },
  title: {
    fontSize: 24,
    fontWeight: 'bold',
    color: nativeColors.white,
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 14,
    color: nativeColors.textMutedDark,
    textAlign: 'center',
    marginBottom: nativeSpacing.xxl,
  },
  button: {
    marginTop: nativeSpacing.sm,
  },
});
