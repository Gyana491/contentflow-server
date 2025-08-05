import { Hono } from 'hono';
import { prisma } from '../lib/prisma';

const linkedinAuth = new Hono();

// LinkedIn OAuth authorization URL
linkedinAuth.get('/authorize', async (c) => {
  const clientId = process.env.LINKEDIN_CLIENT_ID;
  const redirectUri = process.env.LINKEDIN_REDIRECT_URI || 'https://localhost:3000/auth/callback/linkedin';
  
  if (!clientId) {
    return c.json({ error: 'LinkedIn Client ID not configured' });
  }

  // LinkedIn OAuth 2.0 Authorization URL
  const linkedInAuthUrl = new URL('https://www.linkedin.com/oauth/v2/authorization');
  
  // Required parameters for LinkedIn OAuth
  const params = new URLSearchParams({
    response_type: 'code',
    client_id: clientId,
    redirect_uri: redirectUri,
    scope: 'openid profile w_member_social email', // Official LinkedIn OAuth 2.0 scopes
    state: Math.random().toString(36).substring(7), // CSRF protection
  });

  linkedInAuthUrl.search = params.toString();

  return c.json({
    authUrl: linkedInAuthUrl.toString()
  });
});

// Exchange authorization code for access token
linkedinAuth.post('/token', async (c) => {
  try {
    const body = await c.req.json();
    const { code, state } = body;

    if (!code) {
      return c.json({ error: 'Authorization code is required' });
    }

    const clientId = process.env.LINKEDIN_CLIENT_ID;
    const clientSecret = process.env.LINKEDIN_CLIENT_SECRET;
    const redirectUri = process.env.LINKEDIN_REDIRECT_URI || 'https://localhost:3000/auth/callback/linkedin';

    if (!clientId || !clientSecret) {
      return c.json({ error: 'LinkedIn credentials not configured' });
    }

    // Exchange authorization code for access token
    const tokenResponse = await fetch('https://www.linkedin.com/oauth/v2/accessToken', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        code: code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: redirectUri,
      }),
    });

    if (!tokenResponse.ok) {
      const errorText = await tokenResponse.text();
      console.error('LinkedIn token exchange error:', errorText);
      return c.json({ error: 'Failed to exchange authorization code for access token' });
    }

    const tokenData = await tokenResponse.json();

    console.log('LinkedIn token response:', {
      hasAccessToken: !!tokenData.access_token,
      hasRefreshToken: !!tokenData.refresh_token,
      expiresIn: tokenData.expires_in,
      refreshTokenExpiresIn: tokenData.refresh_token_expires_in,
      scope: tokenData.scope
    });

    return c.json({
      access_token: tokenData.access_token,
      expires_in: tokenData.expires_in,
      refresh_token: tokenData.refresh_token,
      refresh_token_expires_in: tokenData.refresh_token_expires_in,
      scope: tokenData.scope,
    });

  } catch (error) {
    console.error('Token exchange error:', error);
    return c.json({ error: 'Internal server error during token exchange' });
  }
});

// Complete LinkedIn OAuth flow and store in database
linkedinAuth.post('/complete', async (c) => {
  try {
    const body = await c.req.json();
    const { accessToken, profile, refreshToken, expiresIn, currentUserId } = body;

    if (!accessToken || !profile) {
      return c.json({ error: 'Access token and profile are required' });
    }

    console.log('Complete OAuth request:', {
      hasAccessToken: !!accessToken,
      hasRefreshToken: !!refreshToken,
      expiresIn,
      profileId: profile.sub || profile.id,
      currentUserId: currentUserId || 'not provided'
    });

    // Get additional profile data from LinkedIn API
    const profileResponse = await fetch('https://api.linkedin.com/v2/userinfo', {
      headers: {
        'Authorization': `Bearer ${accessToken}`,
        'X-Restli-Protocol-Version': '2.0.0',
      },
    });

    if (!profileResponse.ok) {
      return c.json({ 
        error: `LinkedIn API request failed: ${profileResponse.statusText}` 
      });
    }

    const userInfo = await profileResponse.json();
    
    console.log('LinkedIn userInfo response:', JSON.stringify(userInfo, null, 2));
    
    // Convert locale object to string if it's an object
    let localeString = userInfo.locale;
    if (userInfo.locale && typeof userInfo.locale === 'object') {
      localeString = `${userInfo.locale.language}_${userInfo.locale.country}`;
      console.log('Converted locale object to string:', localeString);
    }

    // Check if LinkedIn account is already connected to any user
    const existingLinkedInAuth = await prisma.linkedInAuth.findUnique({
      where: { linkedInId: userInfo.sub },
      include: { user: true }
    });

    if (existingLinkedInAuth) {
      // Update existing LinkedIn auth
      const updatedLinkedInAuth = await prisma.linkedInAuth.update({
        where: { id: existingLinkedInAuth.id },
        data: {
          accessToken,
          refreshToken: refreshToken || existingLinkedInAuth.refreshToken,
          expiresIn: expiresIn || 3600,
          scope: 'openid profile w_member_social email',
          lastRefreshed: new Date(),
          profileFetchedAt: new Date(),
          firstName: userInfo.given_name,
          lastName: userInfo.family_name,
          name: userInfo.name,
          email: userInfo.email,
          emailVerified: userInfo.email_verified,
          profilePicture: userInfo.picture,
          locale: localeString,
        },
        include: { user: true }
      });

      const response = {
        message: 'LinkedIn connection updated successfully',
        user: {
          id: updatedLinkedInAuth.user.id,
          email: updatedLinkedInAuth.user.email,
          firstName: updatedLinkedInAuth.user.firstName,
          lastName: updatedLinkedInAuth.user.lastName,
          emailVerified: updatedLinkedInAuth.user.emailVerified,
        },
        linkedInAuth: {
          id: updatedLinkedInAuth.id,
          linkedInId: updatedLinkedInAuth.linkedInId,
          firstName: updatedLinkedInAuth.firstName,
          lastName: updatedLinkedInAuth.lastName,
          email: updatedLinkedInAuth.email,
          profilePicture: updatedLinkedInAuth.profilePicture,
          connectedAt: updatedLinkedInAuth.connectedAt,
          profileFetchedAt: updatedLinkedInAuth.profileFetchedAt,
        }
      };

      console.log('Sending OAuth update response:', JSON.stringify(response, null, 2))
      return c.json(response);
    }

    // Only proceed if currentUserId is provided (user must be authenticated)
    if (!currentUserId) {
      return c.json({ error: 'User authentication required. Please log in first.' }, 401);
    }

    // Check if the current user exists
    const existingUser = await prisma.user.findUnique({
      where: { id: currentUserId }
    });

    if (!existingUser) {
      return c.json({ error: 'Current user not found' }, 404);
    }

    // Check if current user already has LinkedIn connected
    const existingUserLinkedIn = await prisma.linkedInAuth.findUnique({
      where: { userId: currentUserId }
    });

    if (existingUserLinkedIn) {
      return c.json({ error: 'User already has LinkedIn connected' }, 400);
    }

    // Create LinkedIn auth for the current authenticated user
    const newLinkedInAuth = await prisma.linkedInAuth.create({
      data: {
        userId: currentUserId,
        accessToken,
        refreshToken: refreshToken,
        expiresIn: expiresIn || 3600,
        scope: 'openid profile w_member_social email',
        linkedInId: userInfo.sub,
        firstName: userInfo.given_name,
        lastName: userInfo.family_name,
        name: userInfo.name,
        email: userInfo.email,
        emailVerified: userInfo.email_verified,
        profilePicture: userInfo.picture,
        locale: localeString,
        profileFetchedAt: new Date(),
      },
      include: { user: true }
    });

    const response = {
      message: 'LinkedIn connected to current user successfully',
      user: {
        id: newLinkedInAuth.user.id,
        email: newLinkedInAuth.user.email,
        firstName: newLinkedInAuth.user.firstName,
        lastName: newLinkedInAuth.user.lastName,
        emailVerified: newLinkedInAuth.user.emailVerified,
      },
      linkedInAuth: {
        id: newLinkedInAuth.id,
        linkedInId: newLinkedInAuth.linkedInId,
        firstName: newLinkedInAuth.firstName,
        lastName: newLinkedInAuth.lastName,
        email: newLinkedInAuth.email,
        profilePicture: newLinkedInAuth.profilePicture,
        connectedAt: newLinkedInAuth.connectedAt,
        profileFetchedAt: newLinkedInAuth.profileFetchedAt,
      }
    };

    console.log('Sending OAuth completion response for current user:', JSON.stringify(response, null, 2))
    return c.json(response);

  } catch (error) {
    console.error('Complete OAuth error:', error);
    
    // Provide more specific error messages
    if (error instanceof Error) {
      if (error.message.includes('PrismaClientValidationError')) {
        return c.json({ 
          error: 'Database validation error during OAuth completion',
          details: error.message 
        });
      }
      return c.json({ 
        error: 'Error during OAuth completion',
        details: error.message 
      });
    }
    
    return c.json({ error: 'Internal server error during OAuth completion' });
  }
});

// Refresh access token
linkedinAuth.post('/refresh', async (c) => {
  try {
    const body = await c.req.json();
    const { linkedInAuthId } = body;

    if (!linkedInAuthId) {
      return c.json({ error: 'LinkedIn Auth ID is required' });
    }

    // Get the LinkedIn auth record from database
    const linkedInAuth = await prisma.linkedInAuth.findUnique({
      where: { id: linkedInAuthId }
    });

    if (!linkedInAuth) {
      return c.json({ error: 'LinkedIn connection not found' });
    }

    if (!linkedInAuth.refreshToken) {
      return c.json({ error: 'No refresh token available. Please re-authenticate.' });
    }

    const clientId = process.env.LINKEDIN_CLIENT_ID;
    const clientSecret = process.env.LINKEDIN_CLIENT_SECRET;

    if (!clientId || !clientSecret) {
      return c.json({ error: 'LinkedIn credentials not configured' });
    }

    console.log('Refreshing token for LinkedIn Auth ID:', linkedInAuthId);

    // Exchange refresh token for new access token according to LinkedIn OAuth 2.0 spec
    const tokenResponse = await fetch('https://www.linkedin.com/oauth/v2/accessToken', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({
        grant_type: 'refresh_token',
        refresh_token: linkedInAuth.refreshToken,
        client_id: clientId,
        client_secret: clientSecret,
      }),
    });

    if (!tokenResponse.ok) {
      const errorText = await tokenResponse.text();
      console.error('LinkedIn token refresh error:', errorText);
      
      // If refresh token is invalid/expired, we need to re-authenticate
      if (tokenResponse.status === 400) {
        return c.json({ 
          error: 'Refresh token expired or invalid. Please re-authenticate.',
          requiresReauth: true 
        });
      }
      
      return c.json({ error: 'Failed to refresh access token' });
    }

    const tokenData = await tokenResponse.json();

    console.log('Token refresh successful:', {
      hasNewAccessToken: !!tokenData.access_token,
      hasNewRefreshToken: !!tokenData.refresh_token,
      expiresIn: tokenData.expires_in,
      refreshTokenExpiresIn: tokenData.refresh_token_expires_in
    });

    // Update the database with new tokens
    const updatedLinkedInAuth = await prisma.linkedInAuth.update({
      where: { id: linkedInAuthId },
      data: {
        accessToken: tokenData.access_token,
        refreshToken: tokenData.refresh_token || linkedInAuth.refreshToken, // Keep old refresh token if new one not provided
        expiresIn: tokenData.expires_in,
        lastRefreshed: new Date(),
      }
    });

    return c.json({
      access_token: tokenData.access_token,
      expires_in: tokenData.expires_in,
      refresh_token: tokenData.refresh_token,
      refresh_token_expires_in: tokenData.refresh_token_expires_in,
      scope: tokenData.scope,
      linkedInAuthId: updatedLinkedInAuth.id
    });

  } catch (error) {
    console.error('Token refresh error:', error);
    return c.json({ error: 'Internal server error during token refresh' });
  }
});

// Get LinkedIn profile using userinfo endpoint
linkedinAuth.post('/profile', async (c) => {
  try {
    const body = await c.req.json();
    const { accessToken, linkedInAuthId } = body;

    if (!accessToken && !linkedInAuthId) {
      return c.json({ error: 'Either access token or LinkedIn Auth ID is required' });
    }

    let profile;

    if (accessToken) {
      // Use the userinfo endpoint which provides all the data we need
      const response = await fetch('https://api.linkedin.com/v2/userinfo', {
        headers: {
          'Authorization': `Bearer ${accessToken}`,
          'X-Restli-Protocol-Version': '2.0.0',
        },
      });

      if (!response.ok) {
        return c.json({ 
          error: `LinkedIn API request failed: ${response.statusText}` 
        });
      }

      const userInfo = await response.json();

      // Convert locale object to string if it's an object
      let localeString = userInfo.locale;
      if (userInfo.locale && typeof userInfo.locale === 'object') {
        localeString = `${userInfo.locale.language}_${userInfo.locale.country}`;
      }

      // Map the userinfo response to our profile structure
      profile = {
        id: userInfo.sub,
        firstName: userInfo.given_name,
        lastName: userInfo.family_name,
        name: userInfo.name,
        email: userInfo.email,
        emailVerified: userInfo.email_verified,
        profilePicture: userInfo.picture,
        locale: localeString,
      };
    } else {
      // Get profile from database using linkedInAuthId
      const linkedInAuth = await prisma.linkedInAuth.findUnique({
        where: { id: linkedInAuthId }
      });

      if (!linkedInAuth) {
        return c.json({ error: 'LinkedIn connection not found' });
      }

      // Check if we need to refresh the profile from LinkedIn API
      const shouldRefresh = !linkedInAuth.profileFetchedAt || 
                           new Date(linkedInAuth.profileFetchedAt).getTime() < Date.now() - (24 * 60 * 60 * 1000); // 24 hours

      if (shouldRefresh) {
        try {
          // Try to refresh from LinkedIn API
          const response = await fetch('https://api.linkedin.com/v2/userinfo', {
            headers: {
              'Authorization': `Bearer ${linkedInAuth.accessToken}`,
              'X-Restli-Protocol-Version': '2.0.0',
            },
          });

          if (response.ok) {
            const userInfo = await response.json();
            
            // Convert locale object to string if it's an object
            let localeString = userInfo.locale;
            if (userInfo.locale && typeof userInfo.locale === 'object') {
              localeString = `${userInfo.locale.language}_${userInfo.locale.country}`;
            }
            
            // Update the database with fresh data
            await prisma.linkedInAuth.update({
              where: { id: linkedInAuthId },
              data: {
                firstName: userInfo.given_name,
                lastName: userInfo.family_name,
                name: userInfo.name,
                email: userInfo.email,
                emailVerified: userInfo.email_verified,
                profilePicture: userInfo.picture,
                locale: localeString,
                profileFetchedAt: new Date(),
              }
            });

            profile = {
              id: userInfo.sub,
              firstName: userInfo.given_name,
              lastName: userInfo.family_name,
              name: userInfo.name,
              email: userInfo.email,
              emailVerified: userInfo.email_verified,
              profilePicture: userInfo.picture,
              locale: localeString,
            };
          } else {
            // If API call fails, return cached data
            profile = {
              id: linkedInAuth.linkedInId,
              firstName: linkedInAuth.firstName,
              lastName: linkedInAuth.lastName,
              name: linkedInAuth.name,
              email: linkedInAuth.email,
              emailVerified: linkedInAuth.emailVerified,
              profilePicture: linkedInAuth.profilePicture,
              locale: linkedInAuth.locale,
              headline: linkedInAuth.headline,
              vanityName: linkedInAuth.vanityName,
              industry: linkedInAuth.industry,
              location: linkedInAuth.location,
            };
          }
        } catch (error) {
          // If API call fails, return cached data
          profile = {
            id: linkedInAuth.linkedInId,
            firstName: linkedInAuth.firstName,
            lastName: linkedInAuth.lastName,
            name: linkedInAuth.name,
            email: linkedInAuth.email,
            emailVerified: linkedInAuth.emailVerified,
            profilePicture: linkedInAuth.profilePicture,
            locale: linkedInAuth.locale,
            headline: linkedInAuth.headline,
            vanityName: linkedInAuth.vanityName,
            industry: linkedInAuth.industry,
            location: linkedInAuth.location,
          };
        }
      } else {
        // Return cached data
        profile = {
          id: linkedInAuth.linkedInId,
          firstName: linkedInAuth.firstName,
          lastName: linkedInAuth.lastName,
          name: linkedInAuth.name,
          email: linkedInAuth.email,
          emailVerified: linkedInAuth.emailVerified,
          profilePicture: linkedInAuth.profilePicture,
          locale: linkedInAuth.locale,
          headline: linkedInAuth.headline,
          vanityName: linkedInAuth.vanityName,
          industry: linkedInAuth.industry,
          location: linkedInAuth.location,
        };
      }
    }

    return c.json(profile);

  } catch (error) {
    console.error('Profile fetch error:', error);
    return c.json({ error: 'Internal server error while fetching profile' });
  }
});

// Get LinkedIn connection status
linkedinAuth.get('/status/:linkedInAuthId', async (c) => {
  try {
    const linkedInAuthId = c.req.param('linkedInAuthId');

    if (!linkedInAuthId) {
      return c.json({ error: 'LinkedIn Auth ID is required' });
    }

    const linkedInAuth = await prisma.linkedInAuth.findUnique({
      where: { id: linkedInAuthId },
      include: { user: true }
    });

    if (!linkedInAuth) {
      return c.json({ error: 'LinkedIn connection not found' });
    }

    // Check if token is still valid (basic check)
    const isConnected = linkedInAuth.accessToken && 
                       linkedInAuth.lastRefreshed && 
                       new Date(linkedInAuth.lastRefreshed).getTime() > Date.now() - (linkedInAuth.expiresIn * 1000);

    const profile = {
      id: linkedInAuth.linkedInId,
      firstName: linkedInAuth.firstName,
      lastName: linkedInAuth.lastName,
      name: linkedInAuth.name,
      profilePicture: linkedInAuth.profilePicture,
      email: linkedInAuth.email,
      emailVerified: linkedInAuth.emailVerified,
      locale: linkedInAuth.locale,
      headline: linkedInAuth.headline,
      vanityName: linkedInAuth.vanityName,
      industry: linkedInAuth.industry,
      location: linkedInAuth.location,
    };

    return c.json({
      isConnected,
      user: linkedInAuth.user,
      linkedInAuth: {
        id: linkedInAuth.id,
        linkedInId: linkedInAuth.linkedInId,
        connectedAt: linkedInAuth.connectedAt,
        profileFetchedAt: linkedInAuth.profileFetchedAt,
        lastRefreshed: linkedInAuth.lastRefreshed,
      },
      profile
    });

  } catch (error) {
    console.error('Status check error:', error);
    return c.json({ error: 'Internal server error while checking status' });
  }
});

export default linkedinAuth; 