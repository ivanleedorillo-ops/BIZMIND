declare module 'phaser' {
    namespace Phaser {
        interface CanvasTextureLike {
            context: CanvasRenderingContext2D;
            add: (
                name: string,
                sourceIndex: number,
                x: number,
                y: number,
                width: number,
                height: number,
            ) => void;
            refresh: () => void;
        }

        interface Scene {
            textures: {
                createCanvas: (
                    key: string,
                    width: number,
                    height: number,
                ) => CanvasTextureLike | null;
            };
        }
    }

    export default Phaser;
}
