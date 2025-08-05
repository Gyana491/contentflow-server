interface LinkedInApiResponse<T = any> {
  data: T
  error?: string
}

export class LinkedInApiError extends Error {
  constructor(
    message: string,
    public status?: number,
    public code?: string
  ) {
    super(message)
    this.name = 'LinkedInApiError'
  }
}

export async function makeLinkedInApiCall<T = any>(
  endpoint: string,
  accessToken: string,
  options: RequestInit = {}
): Promise<LinkedInApiResponse<T>> {
  try {
    const response = await fetch(`https://api.linkedin.com/v2${endpoint}`, {
      headers: {
        'Authorization': `Bearer ${accessToken}`,
        'X-Restli-Protocol-Version': '2.0.0',
        'Content-Type': 'application/json',
        ...options.headers,
      },
      ...options,
    })

    if (!response.ok) {
      const errorText = await response.text()
      console.error(`LinkedIn API error (${response.status}):`, errorText)
      
      throw new LinkedInApiError(
        `LinkedIn API request failed: ${response.statusText}`,
        response.status
      )
    }

    const data = await response.json()
    return { data }
  } catch (error) {
    if (error instanceof LinkedInApiError) {
      throw error
    }
    
    console.error('LinkedIn API call error:', error)
    throw new LinkedInApiError(
      error instanceof Error ? error.message : 'Unknown error occurred'
    )
  }
}

export async function getLinkedInProfile(accessToken: string) {
  // Use the OpenID Connect userinfo endpoint which is available with the current scopes
  try {
    const response = await makeLinkedInApiCall('/userinfo', accessToken)
    return response.data
  } catch (error) {
    console.error('Failed to get LinkedIn profile from userinfo endpoint:', error)
    throw error
  }
}

export async function getLinkedInEmail(accessToken: string) {
  // Try the OpenID Connect userinfo endpoint first (includes email with 'email' scope)
  try {
    const response = await makeLinkedInApiCall('/userinfo', accessToken)
    if (response.data.email) {
      return response.data.email
    }
  } catch (error) {
    console.warn('Failed to get email from userinfo endpoint:', error)
  }
  
  // Fallback to the legacy email endpoint
  try {
    const response = await makeLinkedInApiCall(
      '/emailAddress?q=members&projection=(elements*(handle~))',
      accessToken
    )
    
    if (response.data.elements && response.data.elements.length > 0) {
      return response.data.elements[0]['handle~'].emailAddress
    }
  } catch (error) {
    console.warn('Failed to get email from legacy endpoint:', error)
  }
  
  return null
}

export async function getLinkedInProfilePicture(accessToken: string) {
  const response = await makeLinkedInApiCall(
    '/me?projection=(profilePicture(displayImage~:playableStreams))',
    accessToken
  )
  
  if (response.data.profilePicture && 
      response.data.profilePicture['displayImage~'] && 
      response.data.profilePicture['displayImage~'].elements) {
    
    const elements = response.data.profilePicture['displayImage~'].elements
    // Get the highest resolution image
    const highestRes = elements.reduce((prev: any, current: any) => {
      return (prev.width > current.width) ? prev : current
    })
    
    return highestRes.identifiers[0].identifier
  }
  
  // If the above structure doesn't work, try the simpler profilePicture field
  if (response.data.profilePicture?.displayImage) {
    return response.data.profilePicture.displayImage
  }
  
  return null
}

// Register image upload with LinkedIn
export async function registerImageUpload(accessToken: string, authorUrn: string) {
  const response = await makeLinkedInApiCall('/assets?action=registerUpload', accessToken, {
    method: 'POST',
    body: JSON.stringify({
      registerUploadRequest: {
        recipes: [
          "urn:li:digitalmediaRecipe:feedshare-image"
        ],
        owner: authorUrn,
        serviceRelationships: [
          {
            relationshipType: "OWNER",
            identifier: "urn:li:userGeneratedContent"
          }
        ]
      }
    }),
  })
  
  return response.data
}

// Upload image binary to LinkedIn
export async function uploadImageToLinkedIn(uploadUrl: string, imageFile: File, accessToken: string) {
  const response = await fetch(uploadUrl, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${accessToken}`,
    },
    body: imageFile,
  })

  if (!response.ok) {
    throw new LinkedInApiError(`Failed to upload image: ${response.statusText}`, response.status)
  }

  return response
}

export async function createLinkedInPost(
  accessToken: string,
  postData: {
    author: string
    lifecycleState: string
    specificContent: {
      'com.linkedin.ugc.ShareContent': {
        shareCommentary: {
          text: string
        }
        shareMediaCategory: string
        media?: Array<{
          status: string
          description?: { text: string }
          media?: string
          title?: { text: string }
        }>
      }
    }
    visibility: {
      'com.linkedin.ugc.MemberNetworkVisibility': string
    }
  }
) {
  const response = await makeLinkedInApiCall('/ugcPosts', accessToken, {
    method: 'POST',
    body: JSON.stringify(postData),
  })
  
  return response.data
}

export async function getLinkedInPosts(accessToken: string, authorId: string) {
  const response = await makeLinkedInApiCall(
    `/ugcPosts?authors=List(${authorId})&q=authors`,
    accessToken
  )
  
  return response.data
}

// Utility function to check if token is expired
export function isTokenExpired(connectedAt: string, expiresIn: number): boolean {
  const connectedTime = new Date(connectedAt).getTime()
  const expiresAt = connectedTime + (expiresIn * 1000)
  return Date.now() >= expiresAt
}

// Utility function to get time until token expires
export function getTimeUntilExpiry(connectedAt: string, expiresIn: number): number {
  const connectedTime = new Date(connectedAt).getTime()
  const expiresAt = connectedTime + (expiresIn * 1000)
  return Math.max(0, expiresAt - Date.now())
} 