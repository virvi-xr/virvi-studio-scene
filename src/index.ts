// @ts-ignore provided by the Decentraland runtime
import { getSceneInformation } from '~system/Runtime'
import { readConfig } from './config'

// The SDK bundle wrapper calls the exported main(); do not call it again here.
export async function main() {
  try {
    const info = await getSceneInformation({})
    const config = readConfig({ metadata: info?.metadataJson })
    console.log('Virvi Design Studio: API', config.apiUrl)
  } catch (err) {
    console.error('Virvi Design Studio failed to start:', err)
  }
}
