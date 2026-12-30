// The server chooses the client ID and redirect URI that match its token exchange.
export function spotifyAuthUrl(userId: string) {
  return "/api/spotify/authorize?userId=" + encodeURIComponent(userId);
}
