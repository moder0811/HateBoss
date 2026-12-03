import Phaser from 'phaser';
import './style.css';
import { BattleScene } from './scenes/BattleScene';
import { GhostBrideScene } from './scenes/GhostBrideScene';

const config: Phaser.Types.Core.GameConfig = {
  type: Phaser.AUTO,
  parent: 'gameContainer',
  backgroundColor: '#09090b',
  scale: {
    mode: Phaser.Scale.RESIZE,
    autoCenter: Phaser.Scale.CENTER_BOTH,
    width: window.innerWidth,
    height: window.innerHeight,
  },
  scene: [BattleScene, GhostBrideScene],
};

new Phaser.Game(config);
