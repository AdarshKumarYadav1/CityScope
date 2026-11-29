import './global.css';
import { Platform } from 'react-native';
import {
  NavigationContainer,
  getPathFromState,
  getStateFromPath,
  type LinkingOptions,
} from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { StatusBar } from 'expo-status-bar';
import { useTranslation } from 'react-i18next';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import './src/i18n';
import { AuthProvider, useAuth } from './src/context/AuthContext';
import { LoginScreen } from './src/screens/LoginScreen';
import { RegisterScreen } from './src/screens/RegisterScreen';
import { ForgotPasswordScreen } from './src/screens/ForgotPasswordScreen';
import { HomeScreen } from './src/screens/HomeScreen';
import { CommunityFeedScreen } from './src/screens/CommunityFeedScreen';
import { ReportScreen } from './src/screens/ReportScreen';
import { MyReportsScreen } from './src/screens/MyReportsScreen';
import { NearbyIssuesScreen } from './src/screens/NearbyIssuesScreen';
import { NotificationsScreen } from './src/screens/NotificationsScreen';
import { IssueDetailScreen } from './src/screens/IssueDetailScreen';
import { ProfileScreen } from './src/screens/ProfileScreen';
import { LoadingState } from './src/components/ui';

export type AuthStackParamList = {
  Login: undefined;
  Register: undefined;
  ForgotPassword: undefined;
};

export type AppStackParamList = {
  Home: undefined;
  Community: undefined;
  Report: undefined;
  MyReports: undefined;
  Nearby: undefined;
  Notifications: undefined;
  IssueDetail: { issueId: string };
  Profile: undefined;
};

const AuthStack = createNativeStackNavigator<AuthStackParamList>();
const AppStack = createNativeStackNavigator<AppStackParamList>();

const PORTAL_BASE_PATH = '/portal';

function stripPortalBase(rawPath: string): string {
  const [pathOnly, query] = rawPath.split('?');
  let normalized = pathOnly.startsWith('/') ? pathOnly : `/${pathOnly}`;
  if (normalized === PORTAL_BASE_PATH || normalized === `${PORTAL_BASE_PATH}/`) {
    normalized = '/';
  } else if (normalized.startsWith(`${PORTAL_BASE_PATH}/`)) {
    normalized = normalized.slice(PORTAL_BASE_PATH.length) || '/';
  }
  return query ? `${normalized}?${query}` : normalized;
}

function buildWebLinking(
  isAuthenticated: boolean,
  isRecovery: boolean
): LinkingOptions<Record<string, object | undefined>> | undefined {
  if (Platform.OS !== 'web') return undefined;

  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const showAuthFlow = !isAuthenticated || isRecovery;

  const screens = showAuthFlow
    ? {
        Login: 'login',
        Register: 'register',
        ForgotPassword: 'forgot-password',
      }
    : {
        Community: 'community',
        Home: 'dashboard',
        Report: 'report',
        MyReports: 'my-reports',
        Nearby: 'nearby',
        Notifications: 'notifications',
        IssueDetail: 'issues/:issueId',
        Profile: 'profile',
      };

  return {
    prefixes: origin ? [`${origin}${PORTAL_BASE_PATH}`, origin] : [PORTAL_BASE_PATH, '/'],
    config: { screens },
    getStateFromPath: (path, options) => {
      const stripped = stripPortalBase(path);
      const cleanPath = stripped.split('?')[0].replace(/\/+$/, '') || '/';

      if (showAuthFlow) {
        if (cleanPath === '/register') return getStateFromPath('register', options);
        if (cleanPath === '/forgot-password') return getStateFromPath('forgot-password', options);
        return getStateFromPath(isRecovery ? 'forgot-password' : 'login', options);
      }

      if (cleanPath === '/' || cleanPath === '/login' || cleanPath === '/register') {
        return getStateFromPath('community', options);
      }
      return getStateFromPath(stripped.replace(/^\/+/, ''), options);
    },
    getPathFromState: (state, options) => {
      const innerPath = getPathFromState(state, options);
      if (innerPath === '/' || innerPath === '') {
        return `${PORTAL_BASE_PATH}/community`;
      }
      return `${PORTAL_BASE_PATH}${innerPath.startsWith('/') ? innerPath : `/${innerPath}`}`;
    },
  };
}

function RootNavigator() {
  const { session, loading, passwordRecoveryMode } = useAuth();
  const { t } = useTranslation();

  if (loading) {
    return <LoadingState message={t('common.loading')} />;
  }

  const showAuthFlow = !session || passwordRecoveryMode;
  const linking = buildWebLinking(Boolean(session), passwordRecoveryMode);

  return (
    <NavigationContainer linking={linking}>
      {showAuthFlow ? (
        <AuthStack.Navigator
          screenOptions={{ headerShown: false }}
          initialRouteName={passwordRecoveryMode ? 'ForgotPassword' : 'Login'}
        >
          <AuthStack.Screen name="Login" component={LoginScreen} />
          <AuthStack.Screen name="Register" component={RegisterScreen} />
          <AuthStack.Screen name="ForgotPassword" component={ForgotPasswordScreen} />
        </AuthStack.Navigator>
      ) : (
        <AppStack.Navigator initialRouteName="Community" screenOptions={{ headerShown: false }}>
          <AppStack.Screen name="Community" component={CommunityFeedScreen} />
          <AppStack.Screen name="Home" component={HomeScreen} />
          <AppStack.Screen name="Report" component={ReportScreen} />
          <AppStack.Screen name="MyReports" component={MyReportsScreen} />
          <AppStack.Screen name="Nearby" component={NearbyIssuesScreen} />
          <AppStack.Screen name="Notifications" component={NotificationsScreen} />
          <AppStack.Screen name="IssueDetail" component={IssueDetailScreen} />
          <AppStack.Screen name="Profile" component={ProfileScreen} />
        </AppStack.Navigator>
      )}
    </NavigationContainer>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <AuthProvider>
        <RootNavigator />
        <StatusBar style="auto" />
      </AuthProvider>
    </SafeAreaProvider>
  );
}
