import { Config } from '@remotion/cli/config';
import path from 'node:path';

Config.setVideoImageFormat('png');
Config.setPixelFormat('yuv420p');
Config.setOverwriteOutput(true);
Config.setMuted(false);

Config.overrideWebpackConfig((currentConfiguration) => {
    const prevAlias =
        currentConfiguration.resolve?.alias &&
        !Array.isArray(currentConfiguration.resolve.alias)
            ? currentConfiguration.resolve.alias
            : {};
    return {
        ...currentConfiguration,
        resolve: {
            ...currentConfiguration.resolve,
            alias: {
                ...prevAlias,
                '@bizmind': path.resolve(process.cwd(), '../../resources/js'),
            },
        },
    };
});
