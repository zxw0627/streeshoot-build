import { _decorator, Component, Node, instantiate, loader, LightComponent, SkeletalAnimationComponent, CameraComponent } from "cc";
import { ResMgr } from "../Managers/ResMgr";
import { EventMgr } from "../Managers/EventMgr";
import { SoundMgr } from "../Managers/SoundMgr";
import { UIMgr } from "../Managers/UIMgr";
import { ShootCtrl } from "./ShootCtrl";
import { EnmeyMgr } from "./EnmeyMgr";

const { ccclass, property } = _decorator;

var resPkg = {
    scenes_3D: [
        "map/Level1",
        "Env/Env",
    ],

    charactors_3D: [
        "charctors/enemy",
    ],

    UI_atlas: [
    ],

    Sounds: [
        "sounds/BGM0",
        "sounds/Lose",
        "sounds/M60_fire",
        "sounds/Pistol_magin",
        "sounds/Smash",
    ],

    UI_prefabs: [
        "ui_prefabs/MainUI",
    ]
};

@ccclass("Game")
export class Game extends Component {
    public static Instance: Game = null;
    private loadingUI: Node = null;

    private shooter: Node = null;
    private shootCtrl: ShootCtrl = null;

    private showPlayer: Node = null;
    private sunLight: LightComponent = null; 
    private monestRoot: Node = null;
    private gameCamera: CameraComponent = null;
    private enmeyCamera: CameraComponent = null;
    private gameStarted: boolean = false;
    private roadEditor: Node = null;
    private isEnemyGenEnd: boolean = false;


    onLoad(): void {
        if (Game.Instance === null) {
            Game.Instance = this;
        }
        else {
            this.destroy();
            return;
        }

        EventMgr.Instance.add_event_listenner("PlayerDead", this, this.onPlayerDead);
        EventMgr.Instance.add_event_listenner("GenEnemyEnd", this, this.onGenEnmeyEnd);
        this.node.addComponent(EnmeyMgr);
    }

    onGenEnmeyEnd(): void { // 提示一下，敌人生成完成了；
        this.isEnemyGenEnd = true;
    }

    // 游戏失败
    private onPlayerDead(): void {
        this.unscheduleAllCallbacks();
        console.log("游戏失败");
        EventMgr.Instance.dispatch_event("UIEvent_GameOver", { win: false, msg: "游戏失败" });
        this.showGameOverUI("游戏失败，点击屏幕重新开始");
    }

    // 敌人全部生成完成, 所有敌人都被干掉;
    private onPlayerWin(): void { 
        console.log("玩家胜利");
        EventMgr.Instance.dispatch_event("UIEvent_GameOver", { win: true, msg: "玩家胜利" });
        this.showGameOverUI("玩家胜利！点击屏幕再玩一局");
    }

    private _gameOverPending: boolean = false;
    // 显示游戏结束提示，并允许触摸屏幕重新开始
    private showGameOverUI(msg: string): void {
        this._gameOverPending = true;
        // 通过UI事件通知主界面显示提示
        EventMgr.Instance.dispatch_event("UIEvent_ShowTip", { msg: msg });
    }

    // 重新开始(从开始界面重新来)
    public RestartFromStart(): void {
        this._gameOverPending = false;
        this.gameStarted = false;
        this.isEnemyGenEnd = false;
        this.monestRoot.removeAllChildren();
        this.EnterStart();
    }

    // 供UI调用:游戏结束时点击屏幕重启
    public OnScreenTapAfterGameOver(): void {
        if (this._gameOverPending) {
            this.RestartFromStart();
        }
    }

    private _resLoaded: boolean = false;
    gameStart(): void {
        this.loadingUI = UIMgr.Instance.show_ui("ResLoading") as Node;
        this._resLoaded = false;

        ResMgr.Instance.preloadResPackage(resPkg, function(now, total) {
            EventMgr.Instance.dispatch_event("loadProgress", now / total);
        }, function() {
            this._resLoaded = true;
            this.onResLoaded();
        }.bind(this));

        // 加载超时保护:30秒后强制进入游戏(防止卡死在加载页)
        this.scheduleOnce(function() {
            if (!this._resLoaded) {
                console.log("资源加载超时，强制进入游戏");
                this._resLoaded = true;
                this.onResLoaded();
            }
        }.bind(this), 30);
    }

    onResLoaded(): void {
        this.EnterGame();

        if (this.loadingUI) {
            this.loadingUI.removeFromParent();
            this.loadingUI = null;
        }
        ResMgr.Instance.releaseResPackage({UI_prefabs: ["ui_prefabs/ResLoading"]});
    }

    // 进入游戏放游戏内容
    EnterGame(): void {
        // 放我们的地图
        var map_prefab = ResMgr.Instance.getAsset("map/Level1");
        var map = instantiate(map_prefab);
        this.node.addChild(map);

        this.roadEditor = map.getChildByName("roadEditor");
        // end 

        // 放我们的游戏环境物体
        var env_prefab = ResMgr.Instance.getAsset("Env/Env");
        var env = instantiate(env_prefab);
        this.node.addChild(env);

        this.shooter = env.getChildByName("Shooter"); // Env/Shooter节点
        this.shootCtrl = this.shooter.addComponent(ShootCtrl);

        this.gameCamera = env.getChildByName("GameCamera").getComponent(CameraComponent);
        this.shootCtrl.bindCamera(this.gameCamera);
        this.enmeyCamera = env.getChildByName("EnemyCamera").getComponent(CameraComponent);

        this.showPlayer = env.getChildByName("ShowPlayer");
        this.sunLight = env.getChildByName("Main Light").getComponent(LightComponent);
        this.monestRoot = env.getChildByName("monestRoot");
        // end 

        // 释放我们的UI出来;
        UIMgr.Instance.show_ui("MainUI");
        // 

        this.EnterStart();
    }

    public EnterStart(): void {
        this.shooter.active = false;
        this.showPlayer.active = true;

        // this.gameCamera.node.active = true; // 玩家视角的游戏摄像机
        // this.enmeyCamera.node.active = false; // 敌人视角的摄像机

        var anim = this.showPlayer.getComponent(SkeletalAnimationComponent); 
        anim.stop();
        anim.play();

        this.monestRoot.removeAllChildren();
        SoundMgr.Instance.play_music("sounds/BGM0", true);

        EventMgr.Instance.dispatch_event("UIEvent_EnterStart", null);
    }

    public EnterGameMode(): void {
        if (this.gameStarted === true) {
            return;
        }

        // this.gameCamera.node.active = false; // 玩家视角的游戏摄像机
        // this.enmeyCamera.node.active = true; // 敌人视角的摄像机
        // console.log(this.enmeyCamera.node.worldPosition, this.enmeyCamera.node.eulerAngles);
        
        this.gameStarted = true;
        this.shooter.active = true;

        this.showPlayer.active = false;

        this.monestRoot.removeAllChildren();
        SoundMgr.Instance.stop_music();

        // 播放一个拉抢的声音
        SoundMgr.Instance.play_effect("sounds/Pistol_magin");
        // end 

        EventMgr.Instance.dispatch_event("UIEvent_EnterGame", null);

        // 加载关卡数据
        this.isEnemyGenEnd = false;
        EnmeyMgr.Instance.loadLevelData(1, this.roadEditor);
        // end

        // 初始化玩家的数据, 也可以从表格里面根据玩家等级来加载;
        this.shootCtrl.initPlayer({hp: 100, killVlaue: 10,});
        // end 

        this.unscheduleAllCallbacks();

        this.scheduleOnce(function() { // 出兵
            EnmeyMgr.Instance.genEnmeies(this.monestRoot);
        }.bind(this), 3);

        this.scheduleOnce(this.checkGame.bind(this), 3);
    }

    private checkGame(): void {
        if (this.isEnemyGenEnd && this.monestRoot.children.length <= 0) {
            this.onPlayerWin();
            return;
        }

        this.scheduleOnce(this.checkGame.bind(this), 3);
    }

    onDestroy(): void {
        EventMgr.Instance.remove_event_listenner("PlayerDead", this, this.onPlayerDead);
    }
}
