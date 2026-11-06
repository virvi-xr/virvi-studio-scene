// @ts-ignore provided by the Decentraland runtime
import { getSceneInformation } from '~system/Runtime'
import { readConfig } from './config'

export async function main() {
  const info = await getSceneInformation({})
  const config = readConfig({ metadata: info?.metadataJson })
  console.log('Virvi Design Studio: API', config.apiUrl)
}

main().catch((err) => console.error('Virvi Design Studio failed to start:', err))
