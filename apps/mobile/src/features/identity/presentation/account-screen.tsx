import { ActivityIndicator, Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { AuthButton } from './auth-ui';
import { useAuth } from './auth-provider';
import { useOwnPosts, useOwnProfile } from './use-own-profile';
import { profileDisplayName } from '../domain/profile';
import { ScreenShell } from '@/design-system/screen-shell';
import { fonts, palette } from '@/design-system/theme';
import { Avatar, errorMessage } from '@/features/feed/presentation/feed-ui';

export function AccountScreen() {
  const router = useRouter();
  const { session, signOut } = useAuth();
  const profile = useOwnProfile();
  const posts = useOwnPosts();
  const name = profileDisplayName(profile.data, session?.user.fullName || session?.user.email || 'Member');

  return <ScreenShell back>
    <ScrollView style={s.flex} contentContainerStyle={s.scroll}>
      <View style={s.card}>
        {profile.data?.coverImageUrl ? <Image source={{ uri: profile.data.coverImageUrl }} style={s.cover} accessibilityIgnoresInvertColors /> : <View style={s.coverFallback} />}
        <View style={s.identity}>
          <Avatar uri={profile.data?.avatarUrl} name={name} size={84} />
          {profile.isPending ? <ActivityIndicator color={palette.teal} /> : <>
            <Text style={s.name}>{name}</Text>
            {profile.data?.nickname ? <Text style={s.caption}>@{profile.data.nickname}</Text> : null}
            <Text style={s.caption}>{profile.data?.email || session?.user.email}</Text>
            {profile.data?.location ? <Text style={s.meta}>{profile.data.location}</Text> : null}
            {profile.data?.bio ? <Text style={s.bio}>{profile.data.bio}</Text> : null}
          </>}
          {profile.error ? <Text style={s.error}>{errorMessage(profile.error, 'Could not load your website profile.')}</Text> : null}
        </View>
        <View style={s.links}>
          <Pressable onPress={() => router.push('/')} accessibilityRole="button" style={({ pressed }) => [s.link, pressed && { opacity: 0.6 }]}>
            <Ionicons name="home-outline" size={20} color={palette.teal} /><Text style={s.linkText}>Home</Text><Ionicons name="chevron-forward" size={18} color={palette.muted} />
          </Pressable>
          <Pressable onPress={() => router.push('/settings')} accessibilityRole="button" style={({ pressed }) => [s.link, pressed && { opacity: 0.6 }]}>
            <Ionicons name="settings-outline" size={20} color={palette.teal} /><Text style={s.linkText}>Account Settings</Text><Ionicons name="chevron-forward" size={18} color={palette.muted} />
          </Pressable>
          <Pressable onPress={() => router.push('/following')} accessibilityRole="button" style={({ pressed }) => [s.link, pressed && { opacity: 0.6 }]}>
            <Ionicons name="heart-outline" size={20} color={palette.teal} /><Text style={s.linkText}>Following</Text><Ionicons name="chevron-forward" size={18} color={palette.muted} />
          </Pressable>
          <Pressable onPress={() => router.push('/my-pages')} accessibilityRole="button" style={({ pressed }) => [s.link, pressed && { opacity: 0.6 }]}>
            <Ionicons name="business-outline" size={20} color={palette.teal} /><Text style={s.linkText}>My Pages</Text><Ionicons name="chevron-forward" size={18} color={palette.muted} />
          </Pressable>
          <Pressable onPress={() => router.push('/directory')} accessibilityRole="button" style={({ pressed }) => [s.link, pressed && { opacity: 0.6 }]}>
            <Ionicons name="storefront-outline" size={20} color={palette.teal} /><Text style={s.linkText}>Page Directory</Text><Ionicons name="chevron-forward" size={18} color={palette.muted} />
          </Pressable>
        </View>
        <View style={s.signOut}><AuthButton title="Sign out" onPress={() => void signOut().then(() => router.replace('/welcome'))} /></View>
      </View>

      <View style={s.posts}>
        <Text style={s.sectionTitle}>Your posts</Text>
        {posts.isPending ? <ActivityIndicator color={palette.teal} /> : null}
        {posts.error ? <Text style={s.error}>{errorMessage(posts.error, 'Could not load your posts.')}</Text> : null}
        {!posts.isPending && !posts.error && !(posts.data ?? []).length ? <Text style={s.caption}>No posts yet. Posts you share on the website appear here too.</Text> : null}
        {(posts.data ?? []).map(post => <View key={post.id} style={s.post}>
          <Text style={s.postDate}>{formatPostDate(post.createdAt)}</Text>
          {post.content ? <Text style={s.postBody}>{post.content}</Text> : null}
          {post.mediaUrls[0] ? <Image source={{ uri: post.mediaUrls[0] }} style={s.postImage} accessibilityIgnoresInvertColors /> : null}
        </View>)}
      </View>
    </ScrollView>
  </ScreenShell>;
}

function formatPostDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString();
}

const s = StyleSheet.create({
  flex: { flex: 1 },
  scroll: { paddingBottom: 28 },
  card: { margin: 16, backgroundColor: 'white', borderRadius: 20, overflow: 'hidden', borderWidth: 1, borderColor: palette.border },
  cover: { width: '100%', height: 120, backgroundColor: palette.mint },
  coverFallback: { width: '100%', height: 88, backgroundColor: palette.mint },
  identity: { paddingHorizontal: 18, paddingBottom: 18, gap: 6, marginTop: -42 },
  name: { fontFamily: fonts.bold, fontSize: 22, color: palette.ink, marginTop: 8 },
  caption: { fontFamily: fonts.regular, fontSize: 13, color: palette.muted },
  meta: { fontFamily: fonts.regular, fontSize: 13, color: palette.teal },
  bio: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 20, color: palette.ink, marginTop: 4 },
  error: { fontFamily: fonts.regular, fontSize: 13, color: '#B33636', marginTop: 4 },
  links: { marginHorizontal: 18, marginBottom: 12, borderRadius: 14, borderWidth: 1, borderColor: palette.border, overflow: 'hidden' },
  link: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52, paddingHorizontal: 14, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: palette.border },
  linkText: { flex: 1, fontFamily: fonts.bold, fontSize: 15, color: palette.ink },
  signOut: { marginHorizontal: 18, marginBottom: 18 },
  posts: { marginHorizontal: 16, gap: 10 },
  sectionTitle: { fontFamily: fonts.bold, fontSize: 18, color: palette.ink },
  post: { backgroundColor: 'white', borderRadius: 16, padding: 14, borderWidth: 1, borderColor: palette.border, gap: 8 },
  postDate: { fontFamily: fonts.regular, fontSize: 12, color: palette.muted },
  postBody: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 20, color: palette.ink },
  postImage: { width: '100%', height: 180, borderRadius: 12, backgroundColor: palette.mint },
});
