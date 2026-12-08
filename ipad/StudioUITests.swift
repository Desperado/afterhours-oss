import XCTest

final class StudioUITests: XCTestCase {
    func testConnectCoreMIDIInPerformance() {
        let app = XCUIApplication()
        app.launch()
        let web = app.webViews.firstMatch
        let perform = web.buttons["Performance studio"]
        XCTAssertTrue(perform.waitForExistence(timeout: 20))
        perform.tap()
        web.links["USB MIDI"].tap()
        let connect = web.buttons["Connect USB MIDI"]
        if !connect.exists { web.descendants(matching: .any)["USB MIDI + MIDI Learn"].firstMatch.tap() }
        connect.tap()
        let status = web.descendants(matching: .any).matching(NSPredicate(format: "label BEGINSWITH 'MIDI connected'")).firstMatch
        XCTAssertTrue(status.waitForExistence(timeout: 10))

    }

    func testLoadPlayAndExportSong() {
        let app = XCUIApplication()
        app.launch()
        let web = app.webViews.firstMatch
        let load = web.buttons["Load track"]
        XCTAssertTrue(load.waitForExistence(timeout: 20))
        load.tap()
        let play = web.switches["▶ Play"]
        XCTAssertTrue(play.waitForExistence(timeout: 5))
        play.tap()
        XCTAssertTrue(web.staticTexts["Song playing · play the MPK over it"].waitForExistence(timeout: 10))
        let stop = web.buttons["■ Stop"]
        stop.tap()
        web.buttons["Save song…"].tap()
        let saveToFiles = app.cells["Save to Files"]
        XCTAssertTrue(saveToFiles.waitForExistence(timeout: 15))
        saveToFiles.tap()
        XCTAssertTrue(app.buttons["Save"].waitForExistence(timeout: 10))
    }
}
