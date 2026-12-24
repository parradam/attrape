package domain

import (
	"encoding/json"
	"errors"
	"fmt"
	"time"
	_ "time/tzdata" // so timezones don't depend on what the host has installed
)

// Date is a calendar day, held as YYYY-MM-DD so that dates sort and compare as
// text. It has no time or timezone.
type Date string

// ErrInvalidDate is returned for text that isn't a real day.
var ErrInvalidDate = errors.New("date must be a real day, such as 2027-03-05")

// ParseDate returns the day written as YYYY-MM-DD, or ErrInvalidDate.
func ParseDate(s string) (Date, error) {
	if _, err := time.Parse(time.DateOnly, s); err != nil {
		return "", ErrInvalidDate
	}
	return Date(s), nil
}

// UnmarshalJSON refuses anything ParseDate would.
func (d *Date) UnmarshalJSON(b []byte) error {
	var s string
	if err := json.Unmarshal(b, &s); err != nil {
		return ErrInvalidDate
	}
	parsed, err := ParseDate(s)
	if err != nil {
		return err
	}
	*d = parsed
	return nil
}

// DateOf returns the day it is at t in loc.
func DateOf(t time.Time, loc *time.Location) Date {
	return Date(t.In(loc).Format(time.DateOnly))
}

// DaysUntil returns how many days after d o is, negative if it's before. It
// counts calendar days, so clock changes don't matter.
func (d Date) DaysUntil(o Date) int {
	return int(o.midnightUTC().Sub(d.midnightUTC()) / (24 * time.Hour))
}

func (d Date) midnightUTC() time.Time {
	t, _ := time.Parse(time.DateOnly, string(d))
	return t
}

// ParseTimezone returns the timezone with an IANA name such as Europe/London.
// An empty name means UTC. "Local" is refused, as it isn't a real timezone.
func ParseTimezone(name string) (*time.Location, error) {
	loc, err := time.LoadLocation(name)
	if err != nil || name == "Local" {
		return nil, fmt.Errorf("%q isn't a timezone; use a name such as Europe/London", name)
	}
	return loc, nil
}
